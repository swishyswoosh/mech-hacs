"""Animation cleanup accepts disabling cues without exposing enabling controls."""
import pytest
from test_bluetooth_protocol import pkg
from importlib import import_module

command_for = import_module(pkg.__name__ + '.bluetooth_motion').command_for


@pytest.mark.parametrize(('cue', 'cid'), [
    ('head-tracking.stop', 41), ('idle-animations.stop', 10),
    ('interaction.stop', 47), ('trophy.stop', 45),
])
def test_protocol_animation_source_stop(cue, cid):
    assert command_for('protocol', {'action': cue, 'parameters': {}}) == (23, cid, b'\x00')
    with pytest.raises(ValueError):
        command_for('protocol', {'action': cue, 'parameters': {'enabled': True}})
    with pytest.raises(ValueError):
        command_for(cue, {})
