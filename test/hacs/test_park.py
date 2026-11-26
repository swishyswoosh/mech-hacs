"""Park admission at the Bluetooth command boundary."""
import unittest
import asyncio
import test_bluetooth_motion as fixtures


class ParkTests(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixtures.MotionTests.asyncSetUp
    asyncTearDown = fixtures.MotionTests.asyncTearDown
    send = fixtures.MotionTests.send

    async def test_canceled_request_does_not_poison_park_retry(self):
        started, finish = asyncio.Event(), asyncio.Event()
        cleanup = self.session._confirmed_cleanup
        async def failed(*args, **kwargs):
            started.set()
            await finish.wait()
            raise RuntimeError('stop failed')
        self.session._confirmed_cleanup = failed
        request = asyncio.create_task(self.session.set_parked(True))
        await started.wait()
        request.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await request
        task = self.session._park_task
        finish.set()
        with self.assertRaisesRegex(RuntimeError, 'stop failed'):
            await task
        await asyncio.sleep(0)
        self.assertIsNone(self.session._park_task)
        self.session._confirmed_cleanup = cleanup
        await self.session.set_parked(False)
        self.assertFalse(self.session.parked)

    async def test_stop_during_unpark_prevents_late_stance_and_unlock(self):
        await self.session.set_parked(True)
        started, finish = asyncio.Event(), asyncio.Event()
        cleanup = self.session._confirmed_cleanup
        async def held(*args, **kwargs):
            started.set()
            await finish.wait()
            return await cleanup(*args, **kwargs)
        self.session._confirmed_cleanup = held
        leaving = asyncio.create_task(self.session.set_parked(False))
        await started.wait()
        stop = asyncio.create_task(self.session.stop())
        await asyncio.sleep(0)
        before = len(self.gatt.commands)
        finish.set()
        await stop
        with self.assertRaisesRegex(RuntimeError, 'canceled'):
            await leaving
        self.assertTrue(self.session.parked)
        self.assertFalse(any((c['did'],c['cid'],c['data']) == (23,13,b'\x01') for c in self.gatt.commands[before:]))

    async def test_protocol_cues_share_one_lease_but_park_rejects_nested_drive(self):
        await self.session.set_parked(True)
        opened = await self.session.motion.open('tab')
        for action, parameters in [('dome', {'degrees': 40}), ('sound.play', {'sound_id': 'sound:23'}),
                                   ('lights.apply', {'settings': {'front_dome_red': 30}}), ('audio.stop', {})]:
            result = await self.send(opened, 'protocol', {'action': action, 'parameters': parameters})
            opened = {**opened, 'token': result['token']}
            self.assertEqual(result['confirmation'], 'ack')
        before = len(self.gatt.commands)
        with self.assertRaisesRegex(RuntimeError, 'Park'):
            await self.send(opened, 'protocol', {'action': 'heading', 'parameters': {'speed': 30, 'heading': 90, 'flags': 0}})
        self.assertEqual(len(self.gatt.commands), before)
        self.assertTrue(self.gatt.is_connected)

    async def test_park_keeps_nonwheel_controls_and_survives_stop(self):
        self.assertTrue(hasattr(self.session, 'set_parked'))
        await self.session.set_parked(True)
        self.assertTrue(self.session.snapshot()['parked'])
        self.assertTrue(any((c['did'], c['cid'], c['data']) == (23, 13, b'\x02') for c in self.gatt.commands))
        for wire in [(22, 8, bytes([20, 20, 0])), (22, 7, bytes([30, 0, 90, 0])), (23, 5, b'\x00\x07')]:
            with self.assertRaisesRegex(RuntimeError, 'Park'):
                await self.session._exchange(wire, self.session.control_generation)
        opened = await self.session.motion.open('tab')
        result = await self.send(opened, 'dome', {'degrees': 30})
        self.assertEqual(result['confirmation'], 'ack')
        await self.session.stop()
        self.assertTrue(self.session.snapshot()['parked'])
        await self.session.set_parked(False)
        opened = await self.session.motion.open('tab')
        await self.send(opened, 'drive', {'left': 20, 'right': 20, 'flags': 0})
        self.assertTrue(self.gatt.is_connected)
