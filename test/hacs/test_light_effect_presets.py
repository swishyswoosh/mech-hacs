"""Saved light effects remain explicit across catalog and operation admission."""
import json
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).parents[2]))
from custom_components.mech.bluetooth_catalog import catalog, prepare


def library(mode='steady', version=2, **effect_changes):
    preset = {'id': 'saved-lights', 'name': 'My lights', 'values': [10, 20, 30, 40, 50, 60, 70, 80],
              'selected': [True, True, True, False, False, False, False, False]}
    if version == 2:
        preset['effect'] = {'mode': mode, 'periodMs': 1000, 'low': 0, 'high': 100,
                            'durationMs': None, **effect_changes}
    return {'lightPresets.v1': json.dumps({'version': version, 'presets': [preset]})}


@pytest.mark.parametrize('version', [1, 2])
def test_steady_presets_remain_available_and_preserve_selected_channels(version):
    preferences = library(version=version)
    item = next(item for item in catalog('light_presets', preferences)['items'] if item['id'] == 'saved-lights')
    assert item['available'] is True
    plan = prepare('lights.apply', {'preset_id': item['id']}, preferences)
    assert plan.command == (26, 14, b'\x00\x07\x0a\x14\x1e')


@pytest.mark.parametrize('mode', ['pulse', 'flash'])
def test_animated_presets_cannot_be_admitted_as_static_lights(mode):
    preferences = library(mode)
    item = next(item for item in catalog('light_presets', preferences)['items'] if item['id'] == 'saved-lights')
    assert item['available'] is False
    assert 'controller panel' in item['reason']
    with pytest.raises(ValueError, match='controller panel'):
        prepare('lights.apply', {'preset_id': item['id']}, preferences)


@pytest.mark.parametrize('changes', [
    {'mode': 'unknown'}, {'periodMs': 499}, {'periodMs': 10001}, {'periodMs': True},
    {'low': -1}, {'high': 101}, {'low': 51, 'high': 50}, {'low': True},
    {'durationMs': 0}, {'durationMs': 600001}, {'durationMs': True},
])
def test_invalid_v2_effects_are_rejected(changes):
    with pytest.raises(ValueError, match='effect'):
        catalog('light_presets', library(**changes))


def test_version_two_requires_effect_and_retains_original_preference():
    preferences = library(version=1)
    original = preferences['lightPresets.v1'].replace('"version": 1', '"version": 2')
    preferences['lightPresets.v1'] = original
    with pytest.raises(ValueError, match='effect'):
        catalog('light_presets', preferences)
    assert preferences['lightPresets.v1'] == original
