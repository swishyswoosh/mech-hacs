"""Park animation light schedules retain motion admission and STOP cleanup."""
import asyncio
import struct
import unittest
import test_bluetooth_motion as fixtures
from test_bluetooth_protocol import p

class ParkAnimationTests(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixtures.MotionTests.asyncSetUp
    asyncTearDown = fixtures.MotionTests.asyncTearDown
    send = fixtures.MotionTests.send

    async def prepare(self):
        exchange = self.session._exchange
        async def reply(wire, generation, *args, **kwargs):
            packet = await exchange(wire, generation, *args, **kwargs)
            if wire[:2] == (23, 20):
                packet['data'] = struct.pack('>f', 15)
            return packet
        self.session._exchange = reply
        return await self.session.prepare_animation(True)

    async def test_light_schedule_and_dome_share_park_lease_and_stop_retains_connection(self):
        await self.session.set_parked(True)
        self.assertEqual(await self.prepare(), {'degrees': 15})
        opened = await self.session.motion.open('tab')
        recipe = {'version': 1, 'name': 'Animation lights', 'frames': [{'atMs': 0, 'controls': [20]*8, 'transitionMs': 100}]}
        for cue, parameters in [('lights.sequence', {'recipe': recipe}), ('dome', {'degrees': 25}), ('sound.play', {'sound_id': 'sound:23'})]:
            result = await self.send(opened, 'protocol', {'action': cue, 'parameters': parameters})
            opened = {**opened, 'token': result['token']}
        self.assertTrue(self.session._ram_touched)
        await self.session.stop()
        self.assertFalse(self.session._ram_touched)
        self.assertTrue(self.gatt.is_connected)
        self.assertEqual(self.gatt.disconnect_count, 0)
        self.assertTrue(any((c['did'],c['cid'],c['data']) == (23,26,bytes([0,0,255,0,0,254])) for c in self.gatt.commands))
        self.assertFalse(any(c['did']==22 and any(c['data']) for c in self.gatt.commands))
        self.assertFalse(any((c['did'],c['cid'])==(23,5) for c in self.gatt.commands))

    async def test_unverified_or_mixed_schedule_never_reaches_transport(self):
        await self.session.set_parked(True)
        opened = await self.session.motion.open('tab')
        recipe = {'version': 1, 'name': 'Animation lights', 'frames': [{'atMs': 0, 'controls': [20]*8, 'transitionMs': 100}]}
        self.session._firmware_verified = False
        before = len(self.gatt.commands)
        with self.assertRaisesRegex(ValueError, 'firmware preparation'):
            await self.send(opened, 'protocol', {'action':'lights.sequence','parameters':{'recipe':recipe}})
        recipe['frames'][0]['drive'] = 30
        with self.assertRaisesRegex(ValueError, 'Only inline LED'):
            await self.send(opened, 'protocol', {'action':'lights.sequence','parameters':{'recipe':recipe}})
        self.assertEqual(len(self.gatt.commands), before)

    async def test_wrong_firmware_is_rejected_before_light_playback(self):
        self.session._firmware_verified = False
        self.gatt.firmware = bytes(6)
        with self.assertRaisesRegex(ValueError, 'firmware'):
            await self.prepare()
        self.assertFalse(self.session._firmware_verified)
        self.assertFalse(any((c['did'],c['cid'])==(23,26) for c in self.gatt.commands))
