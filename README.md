# Mech

Control Sphero’s R2-D2 from Home Assistant’s sidebar panel and use its sounds
and lights in your automations.

## Installation

With Bluetooth configured to reach your droid, sign in to Home Assistant
2026.11 or newer as an administrator and add Mech through the
[Marketplace](https://www.home-assistant.io/integrations/marketplace/):

<!-- hacs-install-start -->

1. In **Settings → Marketplace → Add from link**, add
   `https://github.com/swishyswoosh/mech-hacs`. Select **Integration** if asked
   for a **Type**.
2. Open **Mech Droid Controller**, select **Install**, and complete setup with
   your droid's **Bluetooth device or address** and **Friendly name**.
3. Disconnect the droid from any other controller, then open **Mech** in the
   sidebar and select **Connect**.

<!-- hacs-install-end -->

For manual installation, extract the contents of
[`mech.zip`](https://github.com/swishyswoosh/mech-hacs/releases/latest/download/mech.zip)
into `custom_components/mech/` in the Home Assistant configuration directory,
then restart Home Assistant and add **Mech Droid Controller** under
**Settings → Devices & services → Add integration**.

## Using the controller

In **Sounds**, search R2-D2's built-in library, select a sound and choose **Play**.
Use **Lights** to adjust colors and brightness; to keep a combination, open
**Presets**, choose **New preset**, enter a name and select **Save preset**.
You can also create light-only sequences in **Protocols → Open protocols**.

Open **Cockpit** for the joystick and dome dial, or **Animations** to choose one
of the droid's built-in animations.

Home Assistant automations can play a sound when the doorbell rings or change
the lights for a notification, even while the panel is closed. Automations are
limited to sounds and lights, and saved paths are unavailable in this integration.

![The Mech sound controls](docs/images/controller-sounds.png)

![The Mech light controls](docs/images/controller-lights.png)

## Connection and maintenance

Keep the Mech panel active while driving or playing an animation, since
switching tabs or apps stops the current activity while keeping Bluetooth
connected. If a wheel stop fails, driving stays disabled until it succeeds;
the dome, stance, sounds and lights remain available.

Stop any activity before updating Mech through **Settings → Updates**, then
restart Home Assistant when prompted. To uninstall it, open Mech in the
Marketplace, choose **Uninstall** from the three-dot menu and confirm. If Mech
is still configured, **Delete and uninstall** also removes its devices and
entities. Follow the restart prompt to finish.

[Releases](https://github.com/swishyswoosh/mech-hacs/releases) ·
[Report an issue](https://github.com/swishyswoosh/mech-hacs/issues)

Copyright (c) 2026 swishyswoosh.

Mech is licensed under [GNU GPLv3 or any later version](LICENSE) (`GPL-3.0-or-later`). Bundled icons, fonts
and dependencies retain their own licenses and attribution notices; see [third-party notices](THIRD_PARTY_NOTICES.md).
