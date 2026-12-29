# Changelog

All notable changes to this project will be documented in this file.

## [2.6.11]

### After the update

- **iPhone: update the NVR plugin to 1.9.7 and the app to 1.5.** Version 1.5 follows in the App Store a few days after this release. Until then a push opens the way it did before and no small window opens when you leave the app.

### Added

- **Act right in the push.** Press and hold a camera push on the iPhone to watch the clip, change to the live picture and switch lights, locks, sirens or blinds, without opening the app. **Talk** takes you to the camera with the microphone on. See [Notifications](https://docs.cameraui.com/notifications/#the-opened-push-on-the-iphone).

- **Choose the sensors in the opened push.** Each camera picks fitting ones by itself, or you put together up to six from any room. You find it in the camera's settings under **Notifications**. See [Notifications](https://docs.cameraui.com/notifications/#what-each-camera-alerts-you-about).

- **Live view and recordings go on in a small window.** Leave the app on the iPhone or iPad while a camera is live or a recording, an event or an episode plays, and it keeps running in a small window. Android already did that for live view and now does it for recordings too. Under **Settings → Appearance** you turn it off for either. See [Live view](https://docs.cameraui.com/cameras/live-view#picture-in-picture-in-the-app).

- **Swipe down to close an event or an episode.** On phones it works on the picture and on the title. See [Recordings](https://docs.cameraui.com/recording/browsing#reading-a-card).

### Changed

- **The same menu on every event.** A right-click or a long press on an event now offers the same actions on Home, below a camera's player, in search results and on the timeline as in **Recordings**, from **Ask the assistant** to **Delete recording**. Episodes got **Ask the assistant** and **Delete episode**. See [Recordings](https://docs.cameraui.com/recording/browsing#reading-a-card).

- **Select several events in more places.** The recordings below a camera's player and the object search in **Recordings** now have it too. Pick **Select** in a card's menu, then delete them together.

- **The app has a card for its pushes.** Under **Settings → Notifications**, **Push on this device** now holds the mute buttons and, on the iPhone, when the sensors in a push can be used. See [Notifications](https://docs.cameraui.com/notifications/#your-notification-settings).

### Fixed

- **A security fix for the app lock on phones.**

- **Privacy zones cover the picture in episodes too.**

- **The menus of the Home Assistant cards work on phones again.** In the Home Assistant app, the sensor view and the camera menus opened without any layout, and a large black area covered the dashboard.

- **Diagnostics in the Windows app no longer call working video hardware broken.** The check reported failed snapshots and decoding on every machine.

## [2.6.10]

### After the update

- **Update the NVR plugin to 1.9.6.** Until then important alerts don't reach your phone without a subscription.

### Good to know

- **Help translate camera.ui into your language.** The texts of the interface and the apps are now public in [cameraui/locales](https://github.com/cameraui/locales), so far in English and German. You can add a language or fix a sentence right in the browser on GitHub, without any code, and a part of the texts is enough to start. The [guide](https://github.com/cameraui/locales/blob/main/CONTRIBUTING.md) shows how.

### Added

- **Costs for more assistant models.** The estimate under an answer now also covers Ollama's cloud models, Mistral, DeepSeek, xAI, Groq, Z.ai and Qwen, and the prices of the other providers are up to date. For any other model you can enter your own price in the model dialog. See [Assistant setup](https://docs.cameraui.com/admin/assistant-setup#thinking-cost-and-limits).

- **A push when your server is offline.** After a power cut or without internet, camera.ui Cloud tells your phones that the server is gone, and again once it is back. You turn it off in the menu next to the server in the cloud server list. See [camera.ui Cloud](https://docs.cameraui.com/remote/cloud#the-cloud-dashboard).

- **Important alerts reach your phone without a subscription.** Smoke, carbon monoxide, gas, heat and water sensors, and problems with remote access. See [Notifications](https://docs.cameraui.com/notifications/#push-without-a-subscription).

- **camera.ui Cloud has its own language setting.** You find it on your account page, and it also applies to the emails and pushes from the cloud. See [camera.ui Cloud](https://docs.cameraui.com/remote/cloud#the-cloud-dashboard).

- **Swipe down to leave fullscreen.** On phones and tablets a swipe down on the picture closes the fullscreen of a camera. See [Live view](https://docs.cameraui.com/cameras/live-view#player-controls).

### Changed

- **The app connects faster at home.** It goes straight to the address it knows and no longer waits for the cloud to answer first.

- **Views with many cameras fill faster.** 16 cameras show their pictures in about half the time.

- **Clearer and more uniform texts.** The whole interface was reworked in English and German: one word for one thing, whole sentences, correct singular and plural. Some labels have a new name, the docs show them. The Apple TV app follows with its next update.

- **Dates, times and numbers follow the chosen language.** Until now some of them, number fields included, came in the language of the browser. Whether the clock has 12 or 24 hours still depends on your device.

- **A camera in fullscreen is the same everywhere.** Camview, Home and the camera page now show the same buttons, on phones the microphone included, and no camera name over the picture. A tap no longer takes you to the camera page, **Open camera** is in the dots menu.

- **Zoomed in, the picture fills the whole phone.** In fullscreen it now runs up to the edges of the screen, beside the notch too. Without zoom it keeps clear of them as before.

- **Recording on request starts at 2 minutes instead of 10.** You can now also pick 1 or 2 minutes, in the **Record** dialog of a camera and in the **Record** step of an automation. Automations you already have keep their time. See [Recording on request](https://docs.cameraui.com/recording/#recording-on-request).

- **The Home Assistant cards follow the language of Home Assistant.** Their names in the card picker, the editor and the messages on the cards also come in German now. See [Dashboard cards](https://docs.cameraui.com/home-assistant/card).

### Fixed

- **Leaving home or turning off a VPN no longer leaves the app hanging.** It now moves to the other address within a few seconds, before it could take up to a minute. Back home it returns to the local connection as soon as the Wi-Fi is up.

- **The live picture no longer freezes after unlocking the phone.** When the connection had died in the meantime, the picture stood still for up to 20 seconds.

- **Refreshing right after opening the app away from home works.** When the app had been in the background since you left, everything on the page could stay empty for half a minute.

- **The login no longer comes up after the phone slept at a bad moment.** When the connection broke just as the app renewed its session, you had to sign in again.

- **After a server restart the app reconnects faster when you are away.** When the address of the tunnel had changed and the cloud answered slowly, opening the app took about ten seconds.

- **Another device at your server's home address no longer brings up the login.** In a foreign network with the same addresses, the app now takes the way from outside.

- **At home the app finds the server again while the cloud is unreachable.** After a restart of the server it stayed offline until the cloud was back.

- **FMP4 sessions no longer use more and more memory.** The memory of plugins that keep an FMP4 session open for a long time (e.g. HomeKit Secure Video) kept growing until the session ended.

- **Outages on the timeline keep their shape and their duration.** The red area of an outage no longer switches between narrow and full width while you scroll or zoom, and the time after **No recording** always counts from the start of the outage.

- **The timeline is smooth with many cameras and events.** Scrolling through a busy day with twelve cameras stuttered on slower devices.

- **Smaller fixes in the interface.**
  - A server certificate that is not valid yet shows the reason under Settings, System instead of an internal name
  - Browsers no longer offer to translate the German interface
  - The reasons why the update of a worker failed or a camera or plugin waits for its worker come in your language
  - OpenRouter's automatic models no longer show a negative cost in the assistant
  - **No recording** no longer lies over a second notice when the camera is disabled or in privacy mode
  - An open page shows it when a camera is disabled or enabled on another device
  - Back from a camera, Camview, **Recordings** and the notifications stand where you had scrolled to
  - The card of a sensor trigger in an automation shows the state by its name instead of `true` or a number
  - A sensor trigger that the assistant set up for one state no longer runs on every change of the sensor
  - A scheduled assistant prompt shows the reason when its push could not be sent
  - When the server does not answer, the message says so in your language instead of `Network Error`
  - The lines around a disabled row in a list stay when you point at it or tap it
  - The first and last entry of a menu follow its round corners when you point at them
  - The menu for descriptions, detections, zones and heatmap of a camera stays open when you turn one on or off
  - **Delete automation** closes the menu before it asks
  - A drag on the timeline that ends with a resting finger stays where you let go
  - Zooming out on the timeline while paused loads what comes into view
  - After a jump into a long gap, the timeline no longer shows the gap as recorded
  - Pictures on the timeline no longer disappear when events follow each other closely
  - A new outage on the timeline no longer moves the icons of the older ones
  - The text of an outage on the timeline no longer lies on the line of a picture
  - The timeline fills by itself once the server answers again

- **Smaller fixes on phones.**
  - The state under Settings, Permissions no longer covers the text next to it
  - Signing in with Face ID or a fingerprint keeps the saved password when the server can't be reached
  - On iPhones, a swipe from the left edge also goes back from your cloud account, **Connect directly** and the sign-in of a server
  - Drawing an area for the zone filter no longer closes the camera page

## [2.6.9]

### Added

- **A higher player for very wide cameras.** **Player format** in the camera's settings under **Interface** shows the picture with black bars in a 16:9 or 4:3 player, on the camera page and when you open an event or episode. Zooming in fills the bars first. See [Camera settings](https://docs.cameraui.com/cameras/settings).

### Fixed

- **You can see when an automation has turned push off.** Push stayed off after the automation was deleted, and nothing in the app showed it. The bell at the top now shows it, and a line in the notification list turns push back on. See [Notifications](https://docs.cameraui.com/notifications/#muting).

- **Playback changes quality without a break.** On Auto, the player took the better quality up to ten seconds after its recording began, sometimes not at all, and showed the loading circle at every change. See [Timeline & playback](https://docs.cameraui.com/recording/timeline-playback).

- **Playback that starts in a gap no longer hangs.** When you let go of the timeline where nothing was recorded, the time stood still, then jumped, and the picture came back seconds late. It now runs on right away and shows the picture as soon as the recording resumes.

- **Turning the phone in fullscreen works again.** The menu behind the dots stayed away after a turn, in landscape a tap on the video no longer brought up the controls while the timeline was on, and the timeline went off when you turned back.

- **Zoom and timeline in fullscreen.** Zooming in grows the picture until it fills the screen, wide cameras no longer stay a narrow strip. The timeline always sits at the bottom of the screen, and you can zoom while it is open. The controls move to the top when the timeline covers the picture, and step aside while you are zoomed in. See [Player controls](https://docs.cameraui.com/cameras/live-view/#player-controls).

- **Pages in the iPhone app no longer stop scrolling.** When the app reloaded while a camera's settings or a dialog were open, no page could be scrolled afterwards.

- **The app has "Forgot password?" on its login.** Until now the link was only on the website. It mails you a link to set a new password.

- **Confirming the email of a new account is more reliable.** The link could be reported as already used or expired right after signing up. It now opens a camera.ui page with a button and works until it expires.

- **Recordings of a disabled camera have their controls.** Play, speed, sound and zoom were missing when you played a recording of a camera that is disabled or in privacy mode.

- **Mistral's thinking models work in the assistant.** Mistral 5 Nano and Flash failed with an error when you saved or used them. Add them as an OpenAI-compatible server. See [Assistant setup](https://docs.cameraui.com/admin/assistant-setup).

- **Smaller fixes in fullscreen.**
  - The switches in the menu behind the dots are dark like the menu, also in the light theme
  - The button for editing shortcuts sits at the left edge again
  - The minimap shows the whole picture again instead of a thin line

## [2.6.8]

### Added

- **Metrics shows how much storage locked recordings take.** In total in the storage overview and per camera in the table, where a click on the amount opens the locks. Needs the NVR plugin 1.9.4. See [Storage & retention](https://docs.cameraui.com/recording/storage#keeping-an-eye-on-usage).

### Changed

- **The first setup picks NCNN on computers with an AMD GPU.** Detection then runs on the GPU instead of the CPU. See [Object detection & AI backends](https://docs.cameraui.com/detection/ai-backends).

- **Cameras need less memory.** Hardware decoding takes less per camera, most of all with 4K H.265, and on Linux the memory an event needed is free again afterwards.

- **Detection needs less CPU.** Checking a camera's picture for motion and preparing it for detection takes less work, most of all on Intel and AMD processors.

- **FFmpeg 8.1.4.** camera.ui's video processing and the bundled FFmpeg move to FFmpeg 8.1.4 with the security fixes of the 8.1 branch.

### Fixed

- **The detection trace shows everything the camera reported.** When object assist found only some of the reported objects, the others were missing from the trace. Boxes from object assist are now labelled as such, no longer as camera AI. See [Events & detections](https://docs.cameraui.com/detection/events-and-detections#the-detection-trace).

- **A damaged H.265 stream can no longer crash a camera's detection on Macs.** This could happen with hardware decoding when parts of the video got lost on the way.

- **AI descriptions know what a door did.** When it opened or closed during an event, the model now also learns the state before. This applies to every sensor on the floor plan.

- **Backups made on Windows can be restored.** Restoring one ended with the message that the file is not a camera.ui backup. Backups you already have work after the update too.

- **Backups keep the known faces intact.** When a face was saved while the backup was made, the faces in it could be damaged. Make a new backup after the update if you rely on an older one.

- **Smaller fixes in the interface.**
  - The fingerprint of the server under Instances opens from a button next to the search, before it sat under the plus button
  - Locked recordings also show on the timeline of an opened event

## [2.6.7]

### After the update

- **Update the NVR plugin to 1.9.2.** Until then locking recordings, recording on request and the switch for the mute buttons in pushes don't work, and Metrics doesn't show how many days fit.

### Added

- **The iPhone app fits the iPhone Duo.** Tab bar and buttons move to the edge next to the clock. Half folded, a camera shows the video on one side of the crease and the timeline on the other. Comes with the next iPhone app update. See [Mobile apps](https://docs.cameraui.com/install/mobile#iphone-duo) and [cameraui.com](https://cameraui.com/#features).

- **Lock recordings in the timeline.** Pick a range to keep it past the retention, for as long as you choose. Locked ranges show yellow on the timeline, and Locked recordings at the top of Detections lists them with their size. See [Timeline & playback](https://docs.cameraui.com/recording/timeline-playback#locking-a-range).

- **Record on request.** Record chosen qualities of a camera for some minutes, also those it does not record otherwise, from the dots menu under the player or with the new Record step in automations. See [Recording](https://docs.cameraui.com/recording/#recording-on-request).

- **Apple TV: the app speaks German.** It follows your Apple TV's language, and Settings → Language picks English or German for each Apple TV. See [Apple TV](https://docs.cameraui.com/install/tv#around-the-app).

- **Each source shows its bitrate.** In a camera's Sources tab the video codec now says what the source sends, for example "H.265 · Main · 5 @ 1.4 Mbit/s". See [Camera settings](https://docs.cameraui.com/cameras/settings#sources).

- **Mute buttons in pushes, per server.** In the app, **Mute buttons** under General in the notification settings removes them from the pushes of this server. **Mute all cameras** in a push now mutes only the cameras of the server it came from. See [Notifications](https://docs.cameraui.com/notifications/#getting-push-on-your-phone).

- **The built-in MQTT broker takes encrypted connections.** Turn on TLS under Settings → MQTT, devices then connect on a second port with the server's certificate. See [MQTT](https://docs.cameraui.com/admin/mqtt#encrypted-connections).

- **Admins see the connected apps of every user.** They show under Settings → Users with the user they belong to, and admins can disconnect any of them. See [Security & 2FA](https://docs.cameraui.com/admin/security#connected-apps).

- **Other apps can use the streaming API.** The new API card under Settings → Streaming makes it reachable on your network, with a login if you want one. Apps then take the camera streams from there, as HLS for example. See [Streaming](https://docs.cameraui.com/admin/streaming#api).

- **Choose the plugins while adding a camera.** The new last step lists your installed plugins, with detection already selected. Before, you had to turn each one on in the camera's settings. See [Adding a camera](https://docs.cameraui.com/cameras/add-camera#plugins).

- **The first setup installs the plugins you need.** Pick your camera brands, what camera.ui should detect and whether you use HomeKit or Home Assistant, and it installs the matching plugins, with the AI plugin that fits your hardware. More can be picked from the store. Plugins now also shows what is still being installed. See [Getting started](https://docs.cameraui.com/intro/getting-started#plugins).

- **Diagnostics find what is wrong with an installation.** Diagnostics under Settings → System checks video hardware, container, plugins and cameras and says how to fix what it finds. Two tests on your own device cover playback, sound and microphone, and show why WebRTC live view doesn't connect. Copy the report when you ask for help, or run `cameraui diagnose` when the server doesn't start. The command comes with the new Docker image or, on bare metal, a [launcher update](https://docs.cameraui.com/install/linux#updating-the-launcher). See [Troubleshooting](https://docs.cameraui.com/troubleshooting/#run-diagnostics).

- **Sensor cards for Home Assistant dashboards.** The new camera.ui Sensor card shows a sensor as on Home, with its controls, and picks icon, row, tile, widget or full view from the size you give it. See [Dashboard cards](https://docs.cameraui.com/home-assistant/card#camera-ui-sensor).

- **A glass look for the Home Assistant cards.** Pick Glass under Appearance in a card's editor, and it turns translucent with a soft shadow, to go with a picture or gradient behind your dashboard. See [Dashboard cards](https://docs.cameraui.com/home-assistant/card#glass-look).

- **Metrics shows how much storage your recordings need.** The storage overview now says what your cameras record per day, what the whole retention takes and, if the disk is too small, how many days fit. See [Storage & retention](https://docs.cameraui.com/recording/storage#keeping-an-eye-on-usage).

- **Assign sensors from the camera.** In a camera's Plugins tab, **Assign sensor** adds a sensor you already have, from Home Assistant or a virtual one for example. Before, this only worked on the Sensors page. See [Sensors](https://docs.cameraui.com/sensors/setup#choose-the-sensors-a-camera-uses).

### Changed

- **The Windows desktop app is signed.** Windows shows S8 Labs UG (haftungsbeschränkt) as the publisher. SmartScreen can still warn about a fresh release. See [Desktop app](https://docs.cameraui.com/install/desktop#windows).

- **The default login works only from your own network.** Do the first sign-in on a new server, or the one after a reset of the master password, from a device there and set your own password. See [Quick start](https://docs.cameraui.com/intro/quick-start#_2-sign-in).

- **The app says why it can't reach your server.** When camera.ui Cloud can't find your server or the server opens at home only, the connecting screen and the bar at the bottom say so. See [Troubleshooting](https://docs.cameraui.com/troubleshooting/#can-t-reach-the-server-remotely).

- **The episode player on phones gives Find this object the whole space.** The story and the search are now two pages below the camera strip, swipe or tap the dots to switch. The story page lists the camera stretches, a tap jumps to one. See [Episodes](https://docs.cameraui.com/detection/episodes#the-episode-player).

- **Recordings use the whole height on tablets and computers.** The cards scroll up under the title, which fades out together with the view options while you scroll.

- **Plugin settings explain the option you pick.** For a choice like Transcoding in the HomeKit plugin, the text below the field now explains the selected option.

- **Home fills wide screens.** On ultrawide monitors Home gets more columns and the tiles keep their size. Before, it stopped at a fixed width and left empty space at the sides. See [Customizing Home](https://docs.cameraui.com/cameras/home-customize#editing-a-page).

- **Adding a server asks you to confirm its certificate.** When you add another camera.ui server, or its certificate changed when you enter the login again, camera.ui shows the fingerprint before the login goes out. The other server shows its own under Instances. See [Instances](https://docs.cameraui.com/admin/instances).

- **The HTTP Request step no longer waits forever.** It fails when the other service takes longer than 30 seconds or sends a very large answer. See [Automation variables](https://docs.cameraui.com/automations/variables#results-of-actions).

- **Webhooks take up to 1 MB.** A call that sends more, a large picture for example, no longer starts the automation. See [Webhook](https://docs.cameraui.com/automations/variables#webhook).

- **Image input loads only a URL typed into the field.** A URL that arrives in a variable, from a webhook for example, is no longer loaded. Picture data in a variable still works. See [Automations](https://docs.cameraui.com/automations/#utilities).

- **An imported blueprint gets new trigger addresses.** Webhook and geofence triggers get a new address and new secrets, so enter them again where they are used. See [Blueprints](https://docs.cameraui.com/automations/blueprints#importing).

- **Sign-in through a proxy covers other websites only when you list them.** A dashboard on another address that calls camera.ui needs an entry under Allowed websites. See [Sign-in through a proxy](https://docs.cameraui.com/remote/proxy-sign-in#in-the-app).

- **Privacy mode covers the detection sensors.** Users who aren't admins don't see what the camera's motion, object, face, plate and audio sensors report, also not later in the history. See [Privacy mode](https://docs.cameraui.com/cameras/privacy-mode#while-it-is-on).

- **Push ends when you sign out.** A phone or browser that signs out, or whose session ends through Sign out other devices or a new password, gets no push from this server until it signs in again. See [Notifications](https://docs.cameraui.com/notifications/#getting-push-on-your-phone).

- **Turning off 2FA asks for your password.** New backup codes do too, on top of the current code. See [Security & 2FA](https://docs.cameraui.com/admin/security#two-factor-authentication).

- **The assistant asks before it remembers or forgets something.** The chat shows the fact, Edit and Allow work as for other tools. See [Assistant](https://docs.cameraui.com/assistant/#what-the-assistant-remembers).

- **The timeline is calmer when a camera did not record.** Only outages still fill the timeline with color. Privacy mode is a purple bar, recordings on another host a blue one, everything else a thin line with an icon that shows the details, now in your language. The same colors and texts show on Apple TV. See [Timeline & playback](https://docs.cameraui.com/recording/timeline-playback#when-a-camera-was-not-recording).

- **An event ends after a day at the latest.** With constant motion the next one starts right away.

### Fixed

- **A security fix for accounts without admin rights.**

- **A security fix for push notifications in the app.**

- **Security fixes for sign-in, sessions and connected apps.**

- **Security fixes for remote servers and streams.**

- **Security fixes for automations, plugins and notifications.**

- **A security fix for backups.**

- **Security fixes for workers, the assistant and MQTT.**

- **The iPhone app no longer closes when you take a photo for an upload.** The same goes for saving an exported recording or picture to Photos.

- **The Cameras page leaves out the event strip without the NVR plugin.** Without the plugin it only said that the NVR plugin is not running. With the plugin installed but stopped, the strip still says so.

- **Detection looks at the right part of the picture with Quick Sync and Vulkan.** On these decoders camera.ui could cut out the wrong area, so boxes sat next to the object or objects were missed. With 10-bit H.265 on Quick Sync, pictures could be missing altogether.

- **Snapshots show the full contrast.** Black came out as dark gray and white as light gray, and the colors of many HD cameras were slightly off.

- **Events get their picture when a worker decodes the camera.** A camera without a plugin that takes its snapshots from a source with the Snapshot role or **Use for snapshot** could end up without an event picture on a worker.

- **Thinking models on OpenAI-compatible servers can use tools.** DeepSeek with thinking turned on rejected the request after the first tool call.

- **Object zones hold with object assist.** A camera that only reports what it saw still notified you when object assist found the object outside the zone. The event now stays in the timeline without a notification, and you get one if the object enters the zone later. See [Zones & privacy](https://docs.cameraui.com/cameras/zones-and-masks).

- **Long press shows the preview on Android.** The preview closed again right after it opened.

- **Smaller fixes in the interface.**
  - Buttons next to a switch, such as Re-sync, are easier to see in light mode
  - Tabs that don't fit scroll to the one you tap and no longer show a dead arrow
  - The tabs in the zone editor scroll on narrow screens instead of cutting off their names
  - In full screen, buttons that don't fit move into the ⋮ menu, together with the switches for shortcuts and timeline
  - The date above a camera's timeline shows the day instead of the year, in the order of your language
  - Camview keeps its name in the German menu
  - On Apple TV an address without a port also finds a server behind a reverse proxy
  - Clocks on Apple TV show AM and PM where your region uses them
  - A long server name on Apple TV no longer runs into the tabs
  - Pointing at one chart in the history of a process shows the value of that moment above the other one too
  - The back button in the automation editor has the same size as everywhere else
  - The view options on Recordings sit at the right edge on phones held sideways
  - Connection details show at a glance whether the last attempt worked and which addresses failed
  - The edit button on Home stays at the bottom when the page shows no categories
  - The categories on Home keep their size and icon when you swipe between rooms on a phone
  - Security in the Home categories shows the alarm system, not a siren in the same room
  - Doors and windows in the Home categories also count a door contact that belongs to a group
  - Bands on the timeline no longer flicker while it moves
  - The age on camera pictures follows your language
  - Temperatures and other sensor values use the decimal separator of your language
  - A heating group with one thermostat says Heating instead of 1 of 1 heating
  - A message you send while the assistant waits for your decision or answer stays in the field, with a hint
  - The assistant tries an answer again that broke off at the provider
  - Delete all notifications in one step: in the selection bar of the list, or by holding or right-clicking the bell's trash button
  - The Training page says what submitted frames are for and that nothing is uploaded on its own
  - A click on a device in the sensor list shows its sensors, Edit is in the row's ⋮ menu

- **Smaller fixes on phones.**
  - The categories on Home reach the screen edges, and while editing their remove buttons are no longer cut off
  - While editing Home, a category can be dragged across the whole page
  - On Android, action sheets sit above the navigation buttons
  - On Android, the loading screen follows light and dark mode, with the next app update
  - Automations on Home can be as wide as the screen
  - The battery no longer squeezes a device's name in the sensor list, open the device to see the charge

## [2.6.6]

### Added

- **Metrics → Storage shows whether the disk keeps up.** **Health** warns per camera and for the whole NVR when the disk falls behind, before anything is lost, and turns critical when recording was lost. The overview also shows the write rate and what a slow disk cost in the last 7 days. Needs NVR plugin 1.9.0. See [Storage & retention](https://docs.cameraui.com/recording/storage#keeping-an-eye-on-usage).

### Changed

- **camera.ui starts faster in the browser and in the app.** Less loads at start: dialogs, the camera settings and recording playback load when you open them.

- **Holding a notification shows all of it.** Hold a notification on a phone or right-click it on a computer, and its picture and full text appear above the menu, like a camera's snapshot.

- **Every sensor has a room.** Adding a sensor or creating a virtual one offers a room, **Default** unless you pick another, and the sensors of a deleted room go to **Default** too. Sensors that had no room are in **Default** after the update. See [Setting up sensors](https://docs.cameraui.com/sensors/setup).

### Fixed

- **A device you switched off gets no pushes from the assistant.** Scheduled prompts like a daily summary and pushes from the chat reached every device, also one switched off under **Settings → Notifications → Devices**. Pushes to chosen devices now also keep to your mute and quiet hours.

- **Tapping a push opens its event again when the iPhone app was closed.** The app stayed on Home instead of opening the event or the sensor history. Comes with the next iPhone app update.

- **Smaller fixes in the interface.**
  - The tables on the Metrics and Workers pages sort by a click on a column title, like the other tables
  - The charts on the Metrics page show the current value as their last bar, and Storage updates every 10 seconds while it is open
  - Metrics opens the same tab again after a reload
  - The storage overview shows used and free space as a bar, a hover or tap on a part shows its size
  - Cameras with the same size no longer swap places in the Camera Storage table
  - The stream list in Metrics → Cameras marks streams that are not running and lists them last
  - The viewers of a share, the device of a session, the encryption of a backup and the plugin version sort too
  - The camera drawer and camera snapshots show a disabled or private camera like the live camera tiles
  - Sensor notifications show the new state and the sensor's icon in the list and the bell
  - A held list entry on a phone no longer reaches the screen edges

## [2.6.5]

### Added

- **Push in the browser.** Chrome, Edge, Firefox and Safari get notifications from your server even with no camera.ui tab open, without the app and without camera.ui Cloud. Turning on notifications in the browser turns it on, later **This device** under **Settings → Notifications** switches it. See [Notifications](https://docs.cameraui.com/notifications/#push-in-the-browser).

- **Pick the pages in the bar on phones.** Under **Settings → Appearance → Navigation**, the first four buttons of the bottom bar can show any page, the menu stays on the right. See [Getting started](https://docs.cameraui.com/intro/getting-started#getting-around).

- **Automations wait for things.** A sensor trigger can fire once a value has held for a while, a door open for ten minutes for example. **Wait for** pauses a flow until a sensor value or a new detection comes. See [Building automations](https://docs.cameraui.com/automations/#conditions).

- **Automations remember values between runs.** **Set variable** can keep a value for the automation or for all automations, a counter for example, and **At most every** lets a flow through once per period. **Stored values** on the Automations page shows what is kept. See [Building automations](https://docs.cameraui.com/automations/#passing-values-between-steps).

- **One automation can run another.** The **Automation** action starts another one with inputs and gets its output back, or turns it on or off. See [Building automations](https://docs.cameraui.com/automations/#actions).

- **Sunrise and sunset in automations.** A new trigger fires at dawn, sunrise, sunset or dusk, and **Time** can start or end at a sun time. The location for it is set under **Settings → System**. See [Building automations](https://docs.cameraui.com/automations/#triggers).

- **The assistant builds automations in the editor.** **Describe it** turns a sentence into steps on the canvas, you check them and save. See [Building automations](https://docs.cameraui.com/automations/#how-a-flow-works).

- **See how a run went in the editor.** **Show in editor** in an automation's **History** frames the steps that ran, and after **Run** the editor shows the run right away. **History** is also in the menu of an automation on the Automations page. See [Building automations](https://docs.cameraui.com/automations/#options-and-running).

- **New templates in the automation store.** Door left open, doorbell not answered, person at night, light at sunset and visitors per day are ready to import. See [Blueprints & store](https://docs.cameraui.com/automations/blueprints#community-blueprints).

### Fixed

- **Alert zones hold for cameras that detect objects themselves.** A notification could still come from outside the zone, although object assist had already found the object there.

- **The keyboard no longer covers fields in dialogs on phones.** Fields further down scroll up above it, and the suggestions of a field open above the field when the keyboard leaves no room below.

- **Server updates no longer get stuck on "Another update is already in progress".** It could happen after camera.ui was restarted in the middle of an update, mostly in Docker, and stayed through further restarts. Comes with the new Docker image or, on bare metal, a [launcher update](https://docs.cameraui.com/install/linux#updating-the-launcher).

- **The automation editor opens with every step in view.** Steps further away from the start of the canvas were outside the view until you pressed **Fit**.

## [2.6.4]

### After the update

- **Apps that read the camera streams over RTSP with the login `admin` and `admin` need the new password.** The update gives that login a random password, you find it under **Settings → Streaming**. Until the apps have it, they get no stream.

### Added

- **Sensors notify you without a camera.** Smoke and water alarms, alarm systems, locks and doorbells send a notification of their own, and contacts, motion sensors or garage doors can too. Each account picks its sensors under **Settings → Notifications** in the new **Sensor Notifications** card, and the bell and the list get a **Sensors** filter. See [Notifications](https://docs.cameraui.com/notifications/#sensor-notifications).

- **Graphs in Metrics.** A click on a row in the system and process tables shows its CPU and memory over the last 30 minutes as a larger graph. See [Settings](https://docs.cameraui.com/admin/settings).

### Changed

- **The Updates page leads to each entry.** A click on a row opens the server's settings, the plugin's page or the Workers page. Every row now has its release notes, not only the ones with an update. See [Updating](https://docs.cameraui.com/install/updating#the-updates-page).

- **System and plugin notifications as tables.** Both cards under **Settings → Notifications** list their entries in a table that sorts by column, and plugins show their name and package. With many plugins a search field appears.

- **Sort tables by column, and names lead to their page.** A click on a column title sorts the tables on Cameras, Plugins, Workers, the storage table in Metrics and in the settings. Camera and plugin names in tables open their page, and in a notification's details the camera and the automation or sensor that sent it do too. See [Getting around](https://docs.cameraui.com/intro/getting-started#getting-around).

- **Table rows show what they hold.** Holding or right-clicking a row in any table shows all its values, so a wide table no longer needs scrolling. Plugin chips in tables open their plugin, and so does the menu of a sensor.

- **Menus only separate their sections.** Entries in a menu no longer have a line between them. A line now only sets the actions at the top or bottom apart from the list.

- **Calmer lists in Menu and Settings.** Rows are slimmer and the groups have rounder corners. The lines between rows start at the text and hide next to a pressed row.

- **The config editors open in their own window.** **Edit go2rtc.yaml** and **Edit camera.ui.yaml** open the file in a large dialog instead of inside the card.

- **Rounder menus and dialogs.** Everything that opens above the page has the same rounded corners now: menus, the notification list, toasts, dialogs and the sign-in card on the desktop, and the small assistant window. On the desktop, menu entries also light up with rounded corners, dialogs leave more room around their title and the notification list is wider.

- **Pick the quality when you export from the timeline.** The download button asks for **Best quality** or **Smallest files** and shows how large each file gets. See [Export & download](https://docs.cameraui.com/recording/export).

- **Smaller changes in the interface.**
  - The building blocks in the automation editor and the floor plan look the same now, and both light up under the mouse
  - In the assistant, the button for a new conversation sits at the top of the list as an icon, and the search field looks like everywhere else
  - In the bell and the notification list, the line next to the entry under the mouse hides, as in menus
  - On a phone, you can drag a step from the sheet onto the automation canvas, as in the floor plan
  - The timelapse button on the timeline opens a list of intervals to pick from, instead of switching to the next one on each click
  - A menu entry that cannot be used yet keeps its name and is greyed out, the reason shows as its tooltip, for example **Delete recordings** of a camera that still records
  - The menu of a device under **Settings → Notifications** opens its plugin
  - On a phone in landscape, the camera view keeps the bar with the camera name at the bottom of the card and shows the picture centered on black above it
  - Pages in **Home**, **Metrics** and **Settings** slide in from the side when you swipe to them or tap their tab
  - The menu of a camera under **Cameras** opens the camera
  - The settings of a camera switch their snapshot to the live picture with the play button and open the camera with **Open camera**

### Fixed

- **Security fixes for streaming.**

- **Object assist keeps objects that stand close together apart.** Two cars or people next to each other became one large box, and an alert zone judged that box as a whole. They now stay separate, like with camera.ui's own detection.

- **Smaller fixes on phones.**
  - In menus, the line above the actions at the bottom now hides next to a highlighted entry, like the other lines
  - Buttons and menu entries now show that they are pressed when you tap them, everywhere in the app
  - Holding a table row with nothing to show no longer leaves the row shrunk
  - The logs of cameras and plugins fill their window down to the buttons
  - Closing the preview of a conversation in the assistant no longer closes the list of conversations too
  - Tapping a row in **Sensors** or **Metrics** no longer leaves its tooltip on top of the window that opens
  - Tapping a greyed-out button or menu entry shows its tooltip, so you see why it is off
  - A swipe between pages in **Home**, **Metrics** and **Settings** moves exactly one page, when you let go

- **Smaller fixes in the interface.**
  - The column titles of the devices table under **Settings → Notifications** have the same size as in the other tables

## [2.6.3]

### Changed

- **Sheets float above the bottom edge.** Menus and panels that slide up from the bottom on phones now keep a small gap to the screen edge. In the app and with camera.ui on the Home Screen, their lower corners follow the rounded corners of the screen. Entries in these menus now light up with rounded corners.

### Fixed

- **Reinstalling the server version that already runs no longer shows as failed.** The Updates page showed an error with Retry after the restart, for example when Home Assistant still offered the update. With the Home Assistant integration 0.6.2, Home Assistant stops offering it once camera.ui runs the new version.

- **Smaller fixes in the interface.**
  - On a computer, the button to rescan existing events is back on the Faces page, at the bottom right
  - In the iOS app, holding a menu entry or link no longer lets you drag it around the screen

## [2.6.2]

### Depending on your setup

- **iOS and Android app: update the app to 1.2 through TestFlight or Google Play.** Until then the app keeps its current interface and gets no further interface updates.

### Added

- **Hold a widget on Home to arrange the page.** Holding a camera card or widget for a moment opens editing, and the widget follows your finger right away. Holding a category in the bar opens editing too. Controls you hold or drag, like a lock or a dimmer, keep working as before. See [Customizing Home](https://docs.cameraui.com/cameras/home-customize#editing-a-page).

- **Hold a tile in Camview to edit the view.** Holding a tile for a moment opens editing, as on Home, and the tile follows your finger right away. See [Camview](https://docs.cameraui.com/cameras/camview#edit-a-view).

- **Find an object in Camview from the top bar.** The new button opens the timeline on Find and stays lit while Find is open, another click ends the search and puts the timeline back as it was. Holding a tile no longer starts a search there. See [Camview](https://docs.cameraui.com/cameras/camview#find-objects-across-the-grid).

- **Remove several cameras at once.** On the Cameras page the dots at the bottom right select in both lists, to remove adopted cameras or hide discovered devices. On the Sensors page they now select in both lists too. See [Adding cameras](https://docs.cameraui.com/cameras/add-camera#discover-a-camera).

- **Every entry has a menu.** Hold a camera, sensor, recording, plugin, face, worker or any other entry on a phone or tablet, or right-click it on a computer, to see what you can do with it. Its dots open the same menu, on a phone from the bottom. Table rows show only their dots, always visible, the other row buttons moved into the menu. Holding a recording or episode lifts a larger preview that plays above the menu, a sensor or camera in a table shows its tile or a snapshot above its row, and an assistant conversation its last answer. Conversations can be renamed there. See [Getting around](https://docs.cameraui.com/intro/getting-started#getting-around).

- **Pin conversations with the assistant.** Pin one from its menu, it stays at the top of the list and is kept when the history is full. See [Assistant](https://docs.cameraui.com/assistant/).

- **Preview events on the timeline.** On a computer, hovering an event picture on the timeline plays a larger preview next to it, and an entry in the detections list plays in place. On a phone or tablet, hold one to see the preview above **Jump to event**. See [Timeline & playback](https://docs.cameraui.com/recording/timeline-playback#reviewing-footage).

- **Swipe alerts in the notification list.** Swipe left to delete an alert, right to mark it read or unread. See [Notifications](https://docs.cameraui.com/notifications/#the-notification-list).

- **The app answers your touch.** In the iOS and Android app you feel a short tap when you hold an entry, swipe an alert or pull the camera page down far enough, pick up a widget, flip a switch, move the sliders of sensor tiles or start talking through a camera. Scrubbing the timeline taps at every event, and so does jumping to an event or recording. The assistant taps when you send, when it waits for your answer or approval and when its answer is done.

- **Pull the camera down to go back.** On a phone, dragging the player down on the camera page goes back, like the back button. See [The camera page](https://docs.cameraui.com/cameras/live-view#the-camera-page).

- **Swipe back on the iPhone.** In the app and in camera.ui on the home screen, a swipe from the left edge goes back wherever the top bar shows a back arrow. See [Mobile apps](https://docs.cameraui.com/install/mobile#going-back).

### Changed

- **Moving widgets on Home follows your finger.** Drop a widget on another and it takes that place, in a row the ones in between move over like in a list. The same goes for a new one dragged in from the widget list, and what you see while dragging is where everything ends up. To group, hold a widget over another until it is marked, past its middle it moves on. See [Customizing Home](https://docs.cameraui.com/cameras/home-customize#editing-a-page).

- **The camera list in the Camview editor works like the widget list on Home.** The plus at the bottom right opens it, on a phone it comes up from the bottom. Drag a camera onto a place or tap it, a camera dropped on a tile replaces it. **Empty place** at the top of the list takes over from the **Add place** button. The plus in an empty place picks a camera on every screen, and **Done** replaces **Save**. See [Camview](https://docs.cameraui.com/cameras/camview#edit-a-view).

- **The buttons at the bottom right follow one pattern on every page.** There are at most two, the main action and the dots, and a selection turns them into one bar with the count, **Select all** and the actions that fit. A Ctrl-click (⌘-click on a Mac) starts a selection too, Esc ends it. **Check for updates** moved to the bottom right, **Rescan existing events** on the Faces page to the top bar and the table switch on the Plugins page next to the gear. See [Getting around](https://docs.cameraui.com/intro/getting-started#getting-around).

- **Editing a page ends in one bar.** Home, Camview, the floor plan and automations show their tools in a bar at the bottom, with the check to finish and the cross to discard. An automation opens for viewing like the floor plan, the pencil starts editing. Creating and deleting a Camview view moved into the view menu at the top left, and the dots above the pencil select tiles without opening the editor. See [Camview](https://docs.cameraui.com/cameras/camview#edit-a-view).

- **A button in the top bar shows and hides the Camview bar.** The arrow on the bar is gone. The bar starts hidden, and on a phone the floating buttons make room for it. It keeps its state in fullscreen, where the button next to the exit button shows and hides it. See [Camview](https://docs.cameraui.com/cameras/camview#control-all-cameras-at-once).

- **Undo, redo and clear sit in the editor.** On the floor plan and in the automation editor they are at the top right of the canvas instead of behind the dots, and the buttons on the canvas look the same in both. The floor plan's compass moved to the top left. See [Floor plan](https://docs.cameraui.com/cameras/floor-plan#drawing).

- **The floor plan opens for viewing.** Admins start drawing with the pencil at the bottom right and keep their changes with the check. The palette and the level tools only show while drawing. See [Floor plan](https://docs.cameraui.com/cameras/floor-plan#drawing).

- **Player controls on a touch screen hide by themselves.** A tap brings them up, and they go a few seconds after your last touch, on camera cards, Camview tiles and in episodes. A Camview tile no longer keeps them up after you shrink it.

- **On a phone, a Camview tile opens the camera page.** The first tap shows the tile's controls as before, the next one opens the camera with its timeline and zoom instead of enlarging the tile. See [Camview](https://docs.cameraui.com/cameras/camview#focus-one-camera).

- **Object assist looks again while the camera keeps reporting.** When it finds nothing at first, often because the subject has barely entered the picture, it tries a few more times and uses the box it finds for zones, faces, plates and the event picture. See [Object assist](https://docs.cameraui.com/detection/ai-backends#object-assist).

- **Smaller changes in the interface.**
  - Swiping an alert in the bell works like in the list, left deletes and right marks it read or unread
  - Episodes in the recordings can be selected and deleted together with events
  - A right-click on a camera, sensor, action or group on Home opens its actions
  - Confirmations that delete, remove or reset something show a red button
  - A right-click on an empty spot no longer opens the browser's menu, text, links, pictures and fields keep it
  - The available backups in the settings have a card of their own with a table, like the other lists there
  - Picking a room in the bar on Home brings the rooms next to it into view
  - The Home Assistant card with `click: ha` shows its controls on the first tap on a touch screen, like with `popup`
  - The trace shows why a recording cannot be played with an icon and a short hint, like the camera card
  - On a camera's own report, the trace shows what object assist found and why the camera's report stayed

### Fixed

- **The history of a face or object sensor shows what each detection saw.** Recognized faces and labels filled the whole range, now they fill only the time a detection ran. Short detections are wide enough to see, and object sensors list their labels too.

- **Sensors of a plugin removed with its data are gone.** They stayed on the cameras before, and the camera's Plugins tab showed them under a long id. The tab no longer lists sensors of plugins that are not installed.

- **An outage band on the timeline ends when the camera records again.** After a short connection drop, a band like "recording without high" could stay open up to now.

- **Object assist looks where something moved.** On a camera that reports a detection without its position, object assist checked the whole picture instead of the moving part, so small or distant subjects were often missed.

- **Alert zones hold on cameras with object assist.** Notifications that wait for a picture could still come from outside the alert zone after object assist had found the object. Now the box it found decides.

- **A camera report without a position no longer lands in every zone.** AI descriptions placed the subject in all zones of the camera, and the assistant listed such events for any zone. They now get only the zones of the box object assist found.

- **Camera reports only get the recognition that fits them.** On a camera that reports without the position, face recognition also ran on vehicle reports and could add the face of someone passing by, and classifiers ran on objects they are not meant for.

- **Smaller fixes on phones.**
  - Shrinking an enlarged Camview tile jumped back to the top of the view instead of staying where you were
  - The back button on the camera page disappeared behind the notice of a disabled or sleeping camera
  - Held sideways, the hint on the Training page left little room for the frames, now it scrolls away with them
  - After swiping to another section in the settings, the back button led to the section before instead of the list
  - Going back from a settings section showed it empty while it slid away
- **Smaller fixes in the interface.**
  - The select buttons in the lists showed their dots side by side, the other dots buttons stack them
  - Moving a floor plan level up or down closed the level menu
  - The buttons at the bottom right disappeared on pages that don't scroll, like Logs or the console, when you turned the mouse wheel or swiped over the top bar
  - The buttons on the Logs page and in the terminal sat closer to the edge than on the other pages
  - The console's buttons looked different from the ones on the Logs page
  - Without a view, Camview still showed the bar at the top
  - Selecting entries showed square boxes on some pages and round marks on others, now it is a round mark everywhere
  - Some event pictures on the timeline showed an extra tag icon
  - The icon of a disabled or private camera filled most of the small picture-in-picture view
  - An opened sensor sometimes left out its last 24 hours although there was room for them

## [2.6.1]

### Depending on your setup

- **Home Assistant: update the [integration](https://docs.cameraui.com/home-assistant/integration#install) to 0.6.1.** Until then the motion, person, vehicle and animal sensors stay on until the whole detection ends.

### After the update

- **Cameras with more than one PTZ or battery: pick one under Camera Drawer > Plugins > Core.** Where camera.ui can't tell which one a camera used, it shows no PTZ control or battery until you pick one in the camera's Plugins tab.

### Added

- **Automations can start over on a new trigger.** Switch on **Restart on new trigger** in the automation's settings: a trigger during a run stops it and starts it again, so a light that goes off after a delay stays on while triggers keep coming. See [Options and running](https://docs.cameraui.com/automations/#options-and-running).

- **Copy and paste nodes in the automation editor.** Ctrl+C, Ctrl+X and Ctrl+V (⌘ on a Mac) copy, cut and paste the selected nodes with their connections, into another automation too, and **Duplicate** in a node's settings copies one. See [Building automations](https://docs.cameraui.com/automations/).

- **Camview holds up to 64 cameras.** New layouts for 32, 40, 46, 52, 58 and 64 cameras, with large and small tiles like the existing ones. See [Camview](https://docs.cameraui.com/cameras/camview#create-a-layout).

- **Fill a Camview layout in one go.** Add all cameras fills the empty places, Remove all cameras empties them again. See [Camview](https://docs.cameraui.com/cameras/camview#edit-a-view).

- **Camview tiles can show snapshots instead of live video.** A tile refreshes a still picture every 2 seconds up to once a minute and shows the camera live when you click it. It can also get its own activity mode, and Select cameras sets both for many tiles at once or removes them. See [Camview](https://docs.cameraui.com/cameras/camview#set-up-each-tile).

- **A Camview tile can hold several cameras.** While editing, **Cameras in this tile** in a tile's options adds them. The tile shows one camera at a time, switches on a timer or jumps to the camera that sees something, like a camera card on Home. See [Camview](https://docs.cameraui.com/cameras/camview#several-cameras-in-one-tile).

### Changed

- **You pick the sensors a camera uses.** In the camera's Plugins tab a check mark on a sensor means the camera uses it: under Detection it is the source of events and recordings, under Core the PTZ or the battery, under Accessories a light, siren or doorbell on the camera. A camera with PTZ from its plugin and from ONVIF moves with the one you picked, in Home Assistant too. See [Set up sensors](https://docs.cameraui.com/sensors/setup#choose-the-sensors-a-camera-uses).

- **Camera tiles and Home Assistant show what a camera sees right now.** The glow and the icons on a tile, in the app and on Apple TV, follow what camera.ui sees in the picture: an object while it is tracked, motion while the motion sensor reports it. Home Assistant's motion, person, vehicle and animal sensors follow the same state instead of staying on until the whole detection ends. See [Camview](https://docs.cameraui.com/cameras/camview#what-a-camera-is-seeing) and [Home Assistant](https://docs.cameraui.com/home-assistant/integration#motion-and-object-detection).

- **Blueprints keep an automation's behaviors.** The exported file carries **Ignore repeated events**, **Wait for completion** and **Restart on new trigger**, and importing it sets them again. See [Blueprints](https://docs.cameraui.com/automations/blueprints#exporting).

- **The Plugins row in a sensor category filters by origin.** It lists where the sensors of a type come from, Virtual included, and no longer turns plugins on or off. Plugins are turned on for a camera under More.

- **Camera credentials only follow a redirect to the same address and port.** A camera that hands its stream to another port or host no longer gets your username and password passed along, the way browsers and curl handle it, and a switch from an encrypted to an unencrypted connection never gets them. If such a camera stops connecting after the update, enter the address it redirects to, with username and password, as its source.

- **The Camview bar opens a list for resolution, streaming and activity mode.** You pick the setting directly instead of clicking through all of them, on phones from a sheet. Each layout remembers its own activity mode. See [Camview](https://docs.cameraui.com/cameras/camview#control-all-cameras-at-once).

- **Camview is edited right in the view.** The pencil keeps every tile where it is, with a still picture, and shows empty places as outlines. Moving, resizing and auto-arrange are part of editing now instead of a separate Rearrange mode, empty places can be removed and added, and dragging a tile works like arranging the Home page. See [Camview](https://docs.cameraui.com/cameras/camview#edit-a-view).

- **On a touch screen a Camview tile shows its controls before it enlarges.** The first tap brings up the controls, the next one enlarges the tile. The camera card in Home Assistant does the same before it opens the dialog. See [Camview](https://docs.cameraui.com/cameras/camview#focus-one-camera).

- **Android 17: the app asks for access to nearby devices.** It needs it to reach your server on the local network, without it the app connects only over the server's external address. See [Mobile apps](https://docs.cameraui.com/install/mobile#connecting-to-your-server).

### Fixed

- **A PTZ tile steers with its own control.** On a camera with two PTZ controls, for example from its plugin and from ONVIF, the home button, the presets and the joystick of one tile moved the camera through the other control.

- **Broken data from a camera or app no longer crashes the streaming service.** Some malformed stream descriptions and packets could stop go2rtc, and with it the streams of every camera. They are now rejected for that one connection.

- **An imported automation keeps the paths of its Switch.** When a Switch's connections weren't drawn in the order of its cases, an exported and re-imported automation sent the cases down each other's paths.

- **The plugin store finds every plugin.** It showed only part of the published plugins, so a search for UniFi Protect, for example, came up empty, and a long search failed.

- **Decimal numbers with a comma.** Number fields take a comma as well as a point, so phones set to a region with a decimal comma can enter values like 0,5.

- **Home keeps its order when you edit a page on another screen size.** Removing, adding or grouping a widget on a page arranged on a different screen, like the phone after the computer, shuffled the other widgets.

- **The round buttons at the bottom of a page also step aside on pages too short to scroll.** Swiping or scrolling down hides them and swiping back brings them back, so what lies under them can be tapped.

- **A security fix for privacy mode.**

- **Security fixes for restoring backups, installing plugins and the desktop app on Windows.**

- **Smaller fixes in the interface.**
  - the color temperature value of a light was cut off on narrow tiles
  - **Ask the assistant** in a notification did nothing while the assistant page was open
  - a Camview layout without a name or with a taken one showed "Validation failed" instead of marking the name field
  - the Camview layout sizes read "1 Cameras"
  - the notices on a camera picture, such as camera disabled, privacy mode, unsupported codec or no recording, each looked different
  - on phones a sheet with a search field slid behind the keyboard when the search found little

## [2.6.0]

**New plugin: UniFi Protect.** Adds the cameras, doorbells and accessories of a UniFi Protect console, with live streams, two-way audio, PTZ and smart detections.

**New plugin: Google Nest.** Adds Nest cameras and doorbells through Google Device Access, with live streams and motion, person and doorbell events.

### Depending on your setup

- **Home Assistant: update the [integration](https://docs.cameraui.com/home-assistant/integration#install) to 0.6.0.** Until then Home Assistant gets no rooms, no grouped devices, none of the new sensor types and no privacy mode switch, and the camera.ui panel stays with administrators.

### After the update

- **Update the NVR plugin to 1.8.0.** Until then **Pause recording** and privacy mode do not stop recording, a disabled camera keeps recording, the new sensor triggers send no push, users without admin rights still see what a camera records in privacy mode, and removing a camera cannot delete its recordings.

- **HomeKit: check rooms and automations of merged accessories once.** Sensors that a plugin groups into one device now share one accessory. The main sensor keeps its room and automations, the other sensors need theirs set again.

### Added

- **A new Home.** Home has a page for your cameras, one you build yourself and one per room that fills itself with the room's cameras and sensors. Sensors, groups, actions such as pausing detection, the floor plan, events and a clock go where you drag them, profiles pick their own layout by screen size, and kiosk mode hides the app around it for a tablet on the wall. The card order and hidden cameras of the old Home are not carried over. See [Home](https://docs.cameraui.com/cameras/home) and [Customizing Home](https://docs.cameraui.com/cameras/home-customize).

- **A camera can get an ONVIF device of its own.** Switch on **ONVIF export** under Streaming in the camera's settings and give it a port. Apps that expect one camera per ONVIF device add it with this address, and apps that search the network for ONVIF devices now find camera.ui. See [ONVIF export](https://docs.cameraui.com/cameras/onvif-export#a-device-per-camera).

- **Sensor cards.** Every sensor shows as a card in the camera's Overview, on the floor plan and when you point at a shortcut. A tap does the main thing, such as switching a light, a swipe sets a level such as the brightness, and the card's icon opens a large view with every setting and the recent history. Unlocking, disarming and the like take a press and hold. See [Controls & states](https://docs.cameraui.com/sensors/controls#cards).

- **Many new sensor types.** Thermostats, covers, fans, valves, scenes, media players, robot vacuums, lawn mowers, buttons, presence, air quality, chimes, displays and many more, and lights get their colors. You operate them from the camera's Overview, use them in automations and find them in HomeKit and Home Assistant, most of them in MQTT too. Plugins can bring them in, and in HomeKit a TV or projector is an accessory of its own that you pair separately. See [Controls & states](https://docs.cameraui.com/sensors/controls#controllable-accessories).

- **Sensors of one device are grouped.** Plugins can bundle the sensors of a device, the contact and temperature of a door sensor say. The Sensors page shows the device as one row with its sensors below, and HomeKit, Home Assistant and MQTT show it as one device. See [Devices](https://docs.cameraui.com/sensors/#devices).

- **Sensors have a room.** Set it in the sensor's edit dialog. Plugins can bring a sensor's room along, a sensor on the floor plan gets the room it sits in, and Home Assistant puts the cameras and sensors it adds from now on into the area of their room. See [The Sensors page](https://docs.cameraui.com/sensors/setup#the-sensors-page).

- **Virtual sensors with the capabilities you pick.** When you create a virtual sensor you pick what it offers, a light with color or a cover with a position say, and what kind it is, a blind or a curtain. Virtual sensors that belong together form one device. See [Virtual sensors](https://docs.cameraui.com/sensors/virtual#group-into-a-device).

- **Imperial units.** **Units** under Settings, System, **Language & units** shows readings in °F, mph and the like, and the floor plan measures in feet and inches. See [Units](https://docs.cameraui.com/admin/system#units).

- **Install a plugin from a file.** **Install from file** on the Plugins page takes a plugin packed as `.tgz`, without publishing it. For plugin authors, `cui deploy --watch` from the camera.ui CLI installs the plugin on every saved change. See [Plugins](https://docs.cameraui.com/plugins/#installing-from-a-file).

- **Mute notifications in the app.** The crossed-out bell in the notification list mutes push and desktop alerts on all your devices for a while, and an alert's details mute just its camera. See [Notifications](https://docs.cameraui.com/notifications/#muting).

- **Pause recording.** A switch in the camera's recording settings stops recording for now without turning it off, so the camera keeps its slot. See [Camera slots](https://docs.cameraui.com/recording/#camera-slots).

- **Remove a camera together with its recordings.** Turn on **Delete recordings and events too** when you remove a camera, and they go with it. Recordings of cameras removed earlier show up under Metrics → Storage as **Removed camera** and can be deleted there. See [Storage](https://docs.cameraui.com/recording/storage#footage-from-removed-cameras).

- **Privacy mode for a camera.** Under General in the camera's settings it hides the camera's live picture and snapshots from everyone, admins included. Recording and detection go on, or pause too with **Privacy mode pauses recording**. Notifications come without a picture, and what is recorded meanwhile is for admins only. Automations, MQTT, Home Assistant and the Apple TV app switch it too. See [Privacy mode](https://docs.cameraui.com/cameras/privacy-mode).

- **Home Assistant: the camera.ui panel for users without admin rights.** With **Cards and panel** set to all users and a viewer token in the integration's options, everyone in Home Assistant sees the panel, signed in as the camera.ui user of that token. See [Sidebar panel](https://docs.cameraui.com/home-assistant/integration#sidebar-panel).

- **Home Assistant: assistant cost and tokens as sensors.** With an admin token the camera.ui device in Home Assistant shows the assistant's tokens of the month and their estimated cost. See [Assistant usage](https://docs.cameraui.com/home-assistant/integration#assistant-usage).

- **Disable an assistant model.** The menu of a model in the assistant settings turns it off without deleting it. Until it is enabled again, the default model answers wherever it was picked, plugins included. See [Assistant setup](https://docs.cameraui.com/admin/assistant-setup#choosing-a-model).

- **MCP clients sign in with your account.** Claude Code, Claude Desktop, Cursor and others open the browser on first use, you sign in to camera.ui and allow the connection, without copying an API token. Settings, Account lists the connected apps under **Connected apps**, where you can disconnect them. See [MCP](https://docs.cameraui.com/admin/assistant-setup#mcp-use-the-instance-from-other-ai-tools).

### Changed

- **Adding a discovered sensor sets it up in one step.** The dialog asks for its name, room, cameras and whether it is exposed. See [The Sensors page](https://docs.cameraui.com/sensors/setup#the-sensors-page).

- **Every sensor can start a camera event.** Under **Sensor Triggers** in the camera's detection settings you can pick nearly any of its sensors, a cover that opens or someone coming home say, not only alarms, contacts and switches. **Notify for sensors** sets which of them push. See [The cascade](https://docs.cameraui.com/detection/motion#the-cascade).

- **A camera's own detection keeps its state when a plugin detects for it.** When you pick another plugin for motion, objects or sound, the camera's own sensor still shows what the camera reports and can start automations. Events come from the plugin you picked. See [Set up sensors](https://docs.cameraui.com/sensors/setup#assign-and-enable-sensors).

- **A click on a sensor shortcut opens its large view.** It no longer switches the sensor right away. To remove a sensor shortcut, long-press it and pick **Remove from image**. See [Shortcuts](https://docs.cameraui.com/cameras/shortcuts#sensor-shortcuts).

- **Alarm systems offer only the modes they have.** camera.ui, the Apple TV app, HomeKit, Home Assistant, MQTT and automations leave out the arm modes an alarm system lacks, such as night mode. See [Controls & states](https://docs.cameraui.com/sensors/controls).

- **ONVIF and RTMP are set per camera.** The switches moved from the sources to Streaming in the camera's settings, which also shows the addresses to copy. The ONVIF export under Settings, Streaming is called **ONVIF server** now. See [Camera settings](https://docs.cameraui.com/cameras/settings#settings).

- **Locks show more of their state.** A lock that reports it shows as jammed in camera.ui, HomeKit, Home Assistant and MQTT. Home Assistant and MQTT also show locking and unlocking, and unknown instead of unlocked for a lock that can't tell its state. See [Controls & states](https://docs.cameraui.com/sensors/controls#controllable-accessories).

- **Sensor history as a chart.** A sensor's history on the Sensors page shows readings as a line and states as a colored band. Point at it to read the values at that moment. See [Sensors page](https://docs.cameraui.com/sensors/setup).

- **Apple TV: every sensor type with its controls.** The Sensors page shows every sensor type. A click switches a sensor or runs a scene, and holding select opens all its controls and its last 24 hours. See [Apple TV](https://docs.cameraui.com/install/tv#sensors).

- **Home Assistant: the integration is in the Marketplace.** Search for camera.ui under **Settings → Marketplace**, or in HACS before Home Assistant 2026.11, and install it without adding a repository first. See [Install](https://docs.cameraui.com/home-assistant/integration#install).

- **Adding a camera goes step by step.** The dialog for a new or discovered camera asks for the camera, how it runs and its sources, and the camera's settings open after adding. Power and connection set activity mode, snapshots, recording and hot mode, so battery and cloud cameras start without a lasting connection. See [Operation](https://docs.cameraui.com/cameras/add-camera#operation).

- **A simpler detection trigger.** Pick what to detect under **Detect**, one of them is enough, and when the automation runs: as soon as it is detected, when the event is over or repeatedly. Faces, plates, sounds and the results of classifier plugins are kinds of their own and show up when a camera has that detection. The trigger watches several cameras or, with **Cameras** left empty, all of them, `{{event.cameraName}}` names the camera and **Camera of the event** takes the snapshot there. An automation whose trigger had no camera yet is switched off once. See [Building automations](https://docs.cameraui.com/automations/#triggers).

- **Smaller changes in different areas.**
  - on phones, menus, pickers and the timeline's calendar and filter open as a sheet at the bottom of the screen
  - the same sensor on several cameras is one row on the Sensors page, a click lists the cameras
  - a filter in the search field of the Sensors page picks the sensor types it lists, analysis stages such as CLIP and Face Recognition are hidden at first
  - the Sensors page marks a camera's sensors while the camera is disabled
  - **Use for snapshot** sits under **Source** in a source's settings, the **Use** group at the bottom of the camera settings is called **Interface** now
  - **Pair New Worker** shows the address a desktop app enters to join as a worker
  - on a server running as the Home Assistant app, the sign-in page says to sign in with a camera.ui user and where to add one
  - fields, buttons, menus, notices and the calendar have the same rounder corners everywhere
  - the notification list takes the full width on phones
  - sheets on phones leave more of the page in view
  - the timeline filter has switches instead of checkboxes, and **Reset filters** at the top puts it back to the defaults
  - a page opens at the top, only the way back to the page you opened it from keeps your place
  - on phones the details of a room or camera on the floor plan open over a darkened page
  - the pencil for editing shortcuts on the camera picture is smaller
  - empty pages show the same notice with a hint what to do next
  - on phones, pieces from the floor plan palette can be dragged onto the plan
  - a camera's settings show readable names for the type, the source roles and the activity and recording modes, the modes with a hint for the picked one
  - withdrawn versions of camera.ui and plugins no longer show in the version list and are not offered as an update

### Fixed

- **Virtual sensors follow automations and Home Assistant.** A virtual lock, garage door or alarm system switched by an automation or Home Assistant over MQTT kept showing it as still on its way, and a virtual doorbell rung by an automation did not reset.

- **Switching off hot mode takes effect right away.** camera.ui kept the camera's stream open until it restarted.

- **Camview plays recordings in the resolution you picked.** They always played in low resolution before. See [Camview](https://docs.cameraui.com/cameras/camview#performance).

- **The desktop app stays quiet during quiet hours.** It still showed alerts and the live view window during quiet hours or while an automation had muted notifications.

- **A control the device turns down no longer counts as done.** When a light, lock or other control refuses a value or doesn't answer, camera.ui and the Apple TV app show the old value again, an automation stops at that step and HomeKit shows No Response. Values set quickly one after another reach the device in order.

- **A sensor goes offline with its device.** While the device, or for a camera's own sensor the camera, is offline, its card shows Offline and can't be switched. Home Assistant shows it as unavailable and HomeKit as No Response, instead of keeping the last state. See [Controls & states](https://docs.cameraui.com/sensors/controls#cards).

- **An update no longer reloads camera.ui while you use it.** It reloaded at the next page change as soon as an update was ready. Now the update notice applies it, the iOS and Android app also when it goes to the background.

- **A disabled camera is no longer recorded.** It kept recording before.

- **Home Assistant no longer tries to stream a disabled camera.** Its camera entity kept trying to open the stream.

- **Live view is more stable with some cameras.** The streaming engine got fixes for RTSP and for H.264 and H.265 streams that arrive damaged.

- **Detection triggers with an object, face or plate filter fire when it matches.** On **Event Start** they checked the filter before the person, face or plate was known and rarely fired, the front door blueprint included. They now fire once per event, as soon as the filter matches, and at the end of an event they know every face and plate of it.

- **A muted camera or recording no longer stops your music on iPhone.** Opening a camera or an event stopped music, for example over CarPlay, in the iOS app and in the Home Assistant app, even with the sound off. Turning the sound on still pauses the music.

- **An instance that keeps the browser out says so.** In the browser it showed **Offline** when its **Allowed websites** did not list this page. It now shows **Blocked**, and switching to it names the address to add there. Instances on plain HTTP no longer show as offline when camera.ui runs over HTTPS. See [Instances](https://docs.cameraui.com/admin/instances).

- **Instances with camera.ui's own certificate show their status.** Such a server stayed offline in the instance list. camera.ui now remembers its certificate when you add it. For one you added before, enter the login again under **Edit**, the card says so. See [Instances](https://docs.cameraui.com/admin/instances).

- **Smaller fixes in the interface.**
  - sensors you assign to a camera on the Sensors page show up under Accessories in the camera's Plugins tab
  - the floor plan and the shortcut menu show sensor states and types in your language
  - a sensor has the same icon on every page
  - the shortcut menu offers gas, carbon monoxide, vibration and the other sensors that were missing there
  - the select all button on the Sensors, Plugins, Faces and Recordings pages no longer speaks of cameras
  - a sensor shortcut no longer ignores clicks after you come back to the camera from another page
  - in Camview, cameras without a recording at that moment no longer flash the live picture while you scrub
  - a plugin without a README or changelog says so instead of showing a spinner that never stops, and its version dialog no longer hangs
  - the app's log no longer lists a harmless browser message about resizing as an error
  - on phones, tapping a button like Shortcuts in the camera view no longer leaves its tooltip on screen
  - downloads, deleting a stretch of recordings and the detection test of a plugin wait for slow disks and for a model that loads, instead of failing with a timeout
  - form messages come in your language and say what is missing, instead of a message like "expected string, received undefined"
  - switching to an instance that can't be reached says why, instead of returning to the list without a word
  - an instance that points back to the server you are on shows as **Active** and no longer starts a switch to Home
  - texts in dialogs use the full width instead of breaking early
  - long values in a camera's overview wrap instead of widening the table, and the support URL opens as a link

## [2.5.1]

### Added

- **Choose which cameras use your recording slots.** When more cameras have recording on than your plan has slots, the new **Recording slots** card under Settings, Recordings lists them. Move a camera up to record it instead of another. This needs NVR plugin 1.7.5. See [Camera slots](https://docs.cameraui.com/recording/#camera-slots).

- **Open your plan from camera.ui.** In the browser and the desktop app, **Manage plan** in the **License & Cloud** card under Settings, Recordings opens your plan in a new tab, and its back arrow closes the tab again. The cloud button under Remote Access does the same for your server list. See [Camera slots](https://docs.cameraui.com/recording/#camera-slots).

- **Settings, Assistant marks a model its provider no longer offers.** It shows as **Not available**, pick another model in its dialog or remove it. See [Assistant setup](https://docs.cameraui.com/admin/assistant-setup/#choosing-a-model).

### Changed

- **Metrics shows what each camera's recording is doing.** The dot in the Camera Storage table tells five states apart: recording, waiting for the next event, no free camera slot, off and stopped. A camera in Event or Ad-hoc mode showed as stopped between events before. The slot and stopped states need NVR plugin 1.7.5. See [Storage](https://docs.cameraui.com/recording/storage#keeping-an-eye-on-usage).

- **Turning on recording registers the server too.** The cloud icon in the **License & Cloud** card under Settings, Recordings first registers a server that isn't linked to your account yet, then goes on with the sign-in. Before, this ended in an error until the server was registered under Remote Access. See [Turning on recording](https://docs.cameraui.com/recording/#turning-on-recording).

- **Windows: the desktop app shows that an update is installing.** A small window stays open until the update is through, then the app opens again by itself. Starting the app in that time says so instead of ending in an error. See [Updating the desktop app](https://docs.cameraui.com/install/updating#updating-the-desktop-app).

- **My contributions filters by server.** With more than one server on your account, the list under Training names the server of each frame and can be narrowed to one. See [Model training](https://docs.cameraui.com/detection/training#submitting-to-the-pool).

- **Ollama models pick their tools first.** A short extra request chooses the tools a question needs, small local models answer far more questions right with it. For a large model switch off **Pick the tools first** in its dialog. See [Assistant setup](https://docs.cameraui.com/admin/assistant-setup/#small-models-and-the-context-window).

### Fixed

- **Windows: Python plugins start again.** Since 2.5.0, plugins such as OpenVINO Legacy and YAMNet stayed on "Starting".

- **A plugin that hangs while starting no longer stays on "Starting".** camera.ui stops it after a few minutes and notes the error in its log. Until now it could not be stopped or restarted either. See [Plugins](https://docs.cameraui.com/plugins/).

- **Plugins no longer miss a camera or sensor that changes while they start or reconnect.** After a restart a plugin could keep treating a camera as offline although it was connected, and HomeKit could show an old sensor state until the sensor changed again.

- **Ollama models no longer lose their tools at random.** The test when saving an Ollama model often failed with small thinking models, and the assistant then answered without tools and pictures, so a question like "What happened today?" got no real answer. camera.ui now asks Ollama what the model supports. Open the model under Settings, Assistant and save it again to repeat the test.

- **Ollama models need less memory.** A model without its own context window gets a smaller one, camera.ui no longer asks Ollama for more context than that, and requests no longer make Ollama load the model again. See [Assistant setup](https://docs.cameraui.com/admin/assistant-setup/#thinking-cost-and-limits).

- **A broken tool call of a local model no longer ends the answer in an error.** Ollama could stop a question with a message like "invalid character after object key", camera.ui now asks the model again.

- **The assistant can ask you back for a free answer.** A question without choices to pick from ended the answer with "Interrupt payload must be JSON-compatible".

- **Smaller fixes in the interface.**
  - A training frame that failed to upload shows the reason as plain text
  - A failed action in your server list or account shows a short sentence in your language instead of a technical message
  - With a camera view in fullscreen, its cameras no longer offer a fullscreen button of their own
  - The tunnel protocol under Settings → Remote shows HTTP/2 instead of an empty field when nothing else is picked
  - An update that went through on a retry no longer shows the error of the first attempt
  - The assistant's cost estimate knows GPT-6.2 and Gemini 4 Carbon and Hydrogen, and Google's price changes in December and January
  - The assistant finds a camera when a local model adds the room to its name

## [2.5.0]

### After the update

- **Pick the instance language under Settings, System.** Until then, everything that follows it stays in English.

- **Switch RTMP on again if you use it.** The RTMP server is off after the update. **RTMP server** under Settings, Streaming starts it again, until then apps that send or take RTMP streams get no connection.

- **Open external MCP servers to users again if they should use them.** **Available to users** on the server under Settings, Assistant does that, until then only admins get its tools.

- **Give Python plugins time on the first start.** camera.ui downloads a new Python runtime and installs their packages again. For AI plugins this takes a few minutes, until then they stay stopped.

### Added

- **A page for your notifications.** **Show all** in the bell opens all alerts, with search, filters and **Ask the assistant**. Admins also find plugin warnings and errors there, **Open log** jumps to the line. See [Notifications](https://docs.cameraui.com/notifications/#the-notification-list).

- **Choose what the bell shows.** The new **Bell** card under Settings, Notifications switches warnings and errors, cameras, plugins, system and automations on or off for the bell, its unread count and the badge on the app icon. Everything stays in the full list. See [Your notification settings](https://docs.cameraui.com/notifications/#your-notification-settings).

- **Notifications in your language.** Notifications, AI descriptions and plugin texts follow the new instance language, and the assistant answers in it instead of the interface language. See [Instance language](https://docs.cameraui.com/admin/system#instance-language).

- **Live view from outside through the cameraui.com relay.** When no direct connection forms, live view and two-way audio can run through an encrypted relay. Switch it on under Settings, Streaming, on a server linked to cameraui.com. A cloud symbol on the player shows admins when the relay carries the stream. See [Remote access](https://docs.cameraui.com/remote/#webrtc).

- **Connect the phone app straight to your server.** **Connect directly** on the app's login page lists the servers on your network or takes your server's address. You confirm its certificate once and sign in with your camera.ui user. Push still needs the camera.ui account. See [Mobile apps](https://docs.cameraui.com/install/mobile#directly).

- **The assistant can search the internet.** Switch on **Web search** under Settings, Assistant, with a model from Anthropic, Gemini, OpenAI or OpenRouter. The pages it used show up as links below the answer. See [Assistant setup](https://docs.cameraui.com/admin/assistant-setup#web-search).

- **Camera alerts open the live view in a screen corner.** The desktop app can show the camera in a small window over your other apps when an alert for it arrives, several cameras side by side or stacked. Switch it on in the new **Live View on Events** card under Settings, Notifications. **Play on another screen** in the player now also sends a camera to a computer running the app. See [Live view on the desktop](https://docs.cameraui.com/notifications/#live-view-on-the-desktop).

- **camera.ui runs on Alpine and other musl-based Linux systems.** `cameraui install` sets it up as an OpenRC service there, and Python plugins work too. Plugins that need glibc, most AI backends among them, show as incompatible. See [Linux (bare-metal)](https://docs.cameraui.com/install/linux).

### Changed

- **WebRTC holds through short drops.** A live view over WebRTC survives a brief Wi-Fi drop or a switch between networks. After falling back to MSE, Auto tries WebRTC again now and then. See [Live view](https://docs.cameraui.com/cameras/live-view#streaming-modes).

- **Cameras without object detection show their motion events.** Home, Recordings and the timeline list motion for these cameras by default. The filter in the Recordings tab of a camera's page keeps its own choice per camera and no longer follows the timeline. See [Live view](https://docs.cameraui.com/cameras/live-view#the-camera-page).

- **Phones sign up for push by themselves.** Once notifications are on and the phone allows them, the app no longer waits for a tap on Sync this device. See [Notifications](https://docs.cameraui.com/notifications/#getting-push-on-your-phone).

- **Sign-in, server list and account pages have a new look.** The app, the desktop app's start window, camera.ui's login page and the pages on cameraui.com, subscription included, share one style. Account now holds the settings, sign out and the active sessions.

- **Sharing a server goes person by person.** Share in a server's menu invites one email address at a time and lists everyone with access, each with a button to remove it. The invited person finds the invitation in their server list, the invite code is gone.

- **Registering a server offers cloud access.** A server registered with cloud access off asks right away whether to turn it on. See [camera.ui Cloud](https://docs.cameraui.com/remote/cloud#enabling-it).

- **The server list tells you about servers you can't reach.** An entry with cloud access off says so, and a server that has been offline for a while shows when it was last online. See [The cloud dashboard](https://docs.cameraui.com/remote/cloud#the-cloud-dashboard).

- **FFmpeg 8.1.3.** camera.ui's video processing and the bundled FFmpeg move to FFmpeg 8.1.3 with the security fixes of the 8.1 branch.

- **Python plugins install faster.** camera.ui installs their packages with uv instead of pip. Downloads run in parallel, and plugins share packages such as numpy through a common cache, so another AI plugin takes seconds and little extra disk space.

- **Video processing needs less CPU.** H.265 decodes about 13 % faster in software, and frames from Intel and NVIDIA hardware decoding reach detection, snapshots and privacy masks in about half the time.

- **Cameras need less graphics memory on NVIDIA cards.** With NVIDIA hardware decoding, each camera takes about 100 MB less memory on the card.

- **The RTMP server is off until you switch it on.** It has its own card with a switch and a port under Settings, Streaming, like the ONVIF export. Each source of a camera has a switch that keeps its stream off the RTMP server. See [Streaming](https://docs.cameraui.com/admin/streaming#rtmp).

- **External MCP servers are for admins until you open them.** Each server has the switch **Available to users**, like the models. See [Assistant setup](https://docs.cameraui.com/admin/assistant-setup#external-mcp-servers).

- **A new user gets a start password from camera.ui.** You only enter name and role, the password is shown once to pass on, and the user sets their own at the first sign-in. **Reset password** in the user list does the same for an existing account. See [Users](https://docs.cameraui.com/admin/users#managing-users).

- **Changing your password or username and setting up 2FA ask for your current password.** Settings, Account now has **Change username** and **Change password**, each opens a dialog. A new profile picture is saved as soon as you pick it. An admin still changes another user without it. See [Security & 2FA](https://docs.cameraui.com/admin/security#password).

- **Downloads show their progress in the apps.** While the phone app or the desktop app loads a recording, a clip or a backup, a bar shows how much has arrived, with a button to cancel. An installed web app on an iPhone or iPad shows the same.

- **A timeline selection of more than a day exports one file per day.** It arrives as a ZIP, like the export in Recordings, instead of one long file. See [Export & download](https://docs.cameraui.com/recording/export#export-a-clip).

- **Scroll back through the logs.** Scrolling up in Logs and in the camera and plugin log dialogs loads older lines. A full log now moves its older part aside instead of cutting it, for camera.ui's own log with the new Docker image or, on bare metal, a [launcher update](https://docs.cameraui.com/install/linux#updating-the-launcher). See [Logs](https://docs.cameraui.com/admin/logs#reading-the-logs).

- **Smaller changes in the interface.**
  - The back arrow returns to the page you came from
  - The three-dot menu in Terminal, Floor Plan and Automation stays open after an action
  - Ignored faces can be deleted directly
  - READMEs, changelogs and the assistant show notes, task lists, footnotes and highlighted code as on GitHub
  - The stores also list featured entries and mark installed plugins
  - Workers mark an available update with an icon next to the version
  - On phones, the sensor tables show the same columns as on a computer
  - The assistant's cost estimate knows the latest models of Anthropic, Google and OpenAI
  - Beta updates sits at the top of the camera.ui card on Settings, System
  - Each card on Settings, Notifications has its own Save button
  - The assistant's usage table can be reset
  - A live view that does not load shows a red symbol in the top right corner instead of covering the picture
  - Fullscreen also hides the browser bars and the system bars, in the browser, the desktop app and the phone apps
  - A Camview in fullscreen can show its timeline
  - The buttons of the automation editor and the floor plan stack in the corner, Run has a button of its own
  - While connecting, the app shows the name of the server
  - An app update that is ready to install also shows in the app's server list and sign-in, not only once a server is open
  - Ask the assistant has its own button on the camera page, on phones on the timeline next to the microphone
  - Detections, zones, heatmap and AI descriptions sit under Layers button on the camera page, snapshot and share under the dots
  - Filter, export and delete on the timeline sit behind an arrow button
  - On phones the timeline zooms by pinching instead of with buttons, on a computer also with Ctrl and scroll
  - Removing a user asks for confirmation first, the master user no longer offers it
  - The Sources tab of a camera groups its fields under headings
  - A source has the switches Audio track and Two-way audio instead of Mute audio and Disable two-way audio
  - The charts on Metrics and Workers show time and value for the column you point at, on phones with a tap

### Fixed

- **Privacy zones are blacked out in pictures from the desktop app.** Event pictures, notification pictures and snapshots of cameras that run in the desktop app showed the area. Pictures taken before the update keep it.

- **Alerts sent to chosen devices stay with their owners.** They no longer show up in every user's notification list.

- **A mute set by an automation stays when you save your notification settings.** Saving anything under Settings, Notifications switched the alerts of a muted account back on.

- **The assistant always gets to an answer.** Scheduled prompts and automation steps no longer end empty or with a lead-in. In the chat, a cut-off or blocked answer says so.

- **NVIDIA hardware encoding works on GeForce GTX 10 and GTX 900 cards again.** 2.4.9 needed a driver that NVIDIA no longer releases for these cards, so hardware encoding failed on them. Newer cards no longer need the latest driver either, any driver from late 2022 on is enough.

- **The sound of a live view no longer runs ahead of the picture.** With MSE streaming it could come up to a second early.

- **Cameras accept a reconnect right away.** camera.ui now ends the RTSP session properly when it closes a stream. Cameras no longer hold the old session for up to a minute and refuse the next connection with "453 Not Enough Bandwidth".

- **The app opens right away when the cloud is unreachable.** Your direct servers show at once, and the server you used last is still reached on your local network.

- **A virtual doorbell no longer rings again after a restart.** If camera.ui restarted shortly after it rang, every later restart brought a new doorbell alert for its cameras.

- **Ring cameras have sound in Apple Home.** At home, live view stayed silent, and talking through the camera cut out.

- **The microphone is off when its button says so.** Pressing the button again while the browser still asked for the microphone, or leaving the camera in that moment, could leave the microphone open.

- **Detection works on a newer picture.** On cameras with a low frame rate, the analysed picture lagged up to a few seconds behind.

- **Fast playback of recordings stays with the picture.** On a slow connection or device, the timeline ran ahead of the picture and the video kept running after a pause. Playback now switches to the low-resolution recording when the chosen one cannot keep the speed.

- **A security fix in video streaming.**

- **A security fix in the live connection between the apps and the server.**

- **A security fix at sign-in.** After several wrong passwords in a row, the sign-in pauses for that user for a while. See [Security & 2FA](https://docs.cameraui.com/admin/security#password).

- **A security fix in the plugin store.**

- **A security fix for user accounts.**

- **A power cut while saving no longer empties the settings.** camera.ui replaces its settings files in one step, and a start that changes nothing no longer writes them.

- **File names of downloads keep umlauts and other non-Latin letters.** The log of a camera named in Cyrillic or with an emoji failed to download, and umlauts came out garbled.

- **Smaller fixes in video processing.**
  - RTSP and RTP streams handle reordered, broken and malformed packets more robustly
  - Rare picture errors in H.265 video are gone
  - On Macs, hardware encoding no longer crashes in rare cases and leaks less memory
  - H.264 streams that lose packets show fewer artifacts with Intel hardware decoding
  - Detection keeps seeing the area of a privacy zone after an event picture was taken
  - A camera with hot mode is no longer connected a second time right after camera.ui starts

- **Smaller fixes in the interface.**
  - Recent events on Home and in Recordings no longer shift when episodes load
  - A drag on an event thumbnail scrolls the timeline
  - On phones and tablets, buttons and tooltips no longer stay on after a touch
  - Plugin READMEs and changelogs are readable in dark mode
  - Logged in users no longer offers Sign out for your own session, the Home Assistant panel or a sign-in proxy
  - On the iPhone, the terminal's key bar and menu no longer close the keyboard
  - A camera shortcut in the camera view shows its preview on the first hover or tap
  - A camera removed in its source leaves the discovered cameras with the next scan
  - A discovered camera that reports its firmware version or serial number as plain digits can be added
  - Stack traces in the logs keep their indentation
  - Turning on the microphone of a camera without sound no longer shows its speaker as on
  - Long entries in a dropdown wrap instead of pushing the page sideways
  - A button in a plugin's settings saves the form first, so your entries stay when the plugin asks for a code or reports an error
  - With a tile expanded in Camview, sound, resolution, streaming mode and the microphone act on that camera only
  - Switching the resolution or the streaming mode of a live view no longer waits a second before the new stream starts
  - After a quick jump in a recording, the timeline no longer runs on from the old position and "No recording" no longer stays over the video
  - On the iPhone, the sound of a recording stays on after a jump on the timeline
  - A resolution or streaming mode picked while a live view still connects is applied
  - The microphone button goes off when the talk connection to the camera drops
  - On a share link, a quick double click on the microphone no longer leaves it open
  - Downloads in an installed web app in Chrome or Edge go straight to the disk, like in a browser tab
  - The desktop app says so when a download breaks off
  - The camera.ui cards in a Home Assistant dashboard no longer cover Home Assistant's top bar while you scroll

- **Smaller fixes in the app.**
  - A cancelled Google or Apple sign-in no longer shows an error
  - The server list no longer shows up empty before your servers appear
  - On the sign-in and server pages, the keyboard no longer covers the field you type in
  - Opening a server goes from the splash screen straight to the sign-in, without a connecting screen flashing in between

## [2.4.9]

### Added

- **Move and rename terminal tabs.** Drag a tab to move it, on a phone hold it briefly first. A double click or double tap renames it.

- **Keep a terminal session running.** The pin in the terminal's menu keeps a tab and its shell running on the server. After a reload or on another device, the tab opens the same shell with its output. Reconnect moved into the same menu.

### Fixed

- **Buttons work over remote access through Cloudflare.** Some of them failed with "Unsupported Media Type", such as turning on a plugin for a camera, restarting a plugin or the server, and signing out.

- **The terminal on phones leaves the keyboard as it is.** The key bar, the tabs and the buttons no longer open the keyboard when it is closed, or close it when it is open.

- **Zoom on the camera page in landscape.** A double tap zooms there too, not only pinching. A zoom started in landscape stays when you turn the phone upright, and the player grows taller with it.

- **Smaller fixes in the interface.**
  - The dots below the timeline hide while you export or delete
  - The close button of a terminal tab no longer turns dark on hover in light mode

## [2.4.8]

### After the update

- **Update the Home Assistant plugin to 1.1.0.** Until then no cameras from Home Assistant show up under Cameras → Discovered.

- **Update the Reolink plugin to 1.3.8.** Until then the camera moves in jerks while you hold the joystick.

### Added

- **Export from the Camview timeline.** With one camera in the view or one tile expanded, the timeline has Export, as on the camera page.

- **Cameras from Home Assistant.** The cameras of your other Home Assistant integrations show up under Cameras → Discovered. The stream comes through Home Assistant and records like any other camera, and the camera brings its own motion, person, vehicle and animal sensors, battery, light and siren along. Two-way audio works where Home Assistant offers it. See [Import from Home Assistant](https://docs.cameraui.com/home-assistant/import#cameras).

- **Your cameras as an ONVIF device.** Another NVR, an ONVIF client or the ONVIF integration of Home Assistant can add camera.ui as an ONVIF camera, each camera with its streams from high to low resolution. The answers follow the ONVIF specification, so clients that check them strictly accept it too. It stays off until you turn it on under Settings → Streaming, and single streams can be left out in a camera's Sources tab. Without host networking, publish port 2005 as well. See [ONVIF export](https://docs.cameraui.com/cameras/onvif-export).

- **Choose the sounds per camera.** Settings → Detection lists the sounds that count for a camera, all selected at first. A sound you deselect starts no event, push or automation on that camera. Automations can change the selection with Camera control. See [Audio detection](https://docs.cameraui.com/detection/audio).

- **Apple TV: choose the cameras for the Top Shelf.** Settings → Top Shelf picks the cameras whose events show there.

- **Apple TV: more filters for events.** Filter in the Events tab narrows the list to cameras or rooms, favorites, events or episodes, single sounds, and vehicle type and color.

### Changed

- **Camview has a control bar at the bottom.** It replaces the button in the corner and holds the same controls. The microphone in its middle talks to all cameras right away, without a dialog. The arrow at its end folds the bar back into a button, in fullscreen a button at the top shows it.

- **The recordings below a camera follow its timeline filter.** A camera that only reports motion lists its motion events once its timeline shows motion. Buttons at the bottom right replace the bar above the list: one filters by text, day, confidence, label, the camera's sensors and sounds and by vehicle, the one above it turns on the zone filter.

- **The camera page leaves more room for the recordings.** The player takes up to half the height, a wide picture less.

- **RTSP clients without a query get one video and one audio track.** They got every track of the stream before. A query in the URL still picks the tracks.

- **Settings pages replace the config editor.** The new Streaming page holds RTSP, the ONVIF export, WebRTC with STUN and TURN and the other ports. System adds ports, address, local discovery and logging, Remote Access the reverse proxy, sign-in through a proxy and the tunnel protocol. Most changes apply without a restart, and the YAML files stay under Advanced on System and Streaming. See [Streaming](https://docs.cameraui.com/admin/streaming).

- **Recordings show when a filter is active.** A dot on the filter button marks it, also while the filter sidebar is closed, and Reset filters at the bottom of the sidebar clears them all. On the desktop the filter button replaces the arrow beside the title.

- **The camera page on a phone in landscape shows the camera larger.** The camera takes the width its picture needs at full height, and the timeline beside it gets the rest. On a narrow timeline, filter, export and delete sit behind a button with three dots, and the zoom buttons are hidden.

- **Number fields have the same buttons everywhere.** Values you change in steps, like a confidence, a timeout or a count, have arrows in the field, on phones and tablets − and + on both sides. Tapping them changes the value without opening the keyboard. Ports and other values you type in full have none.

- **Smaller changes in the settings.**
  - The settings pages are sorted alphabetically
  - Save stays off until something in its card changed
  - Profile and Password are one card
  - Every card opens with a short description
  - The German texts say "du" throughout

### Fixed

- **The PTZ joystick moves the camera evenly.** The camera turned in jerks, crept along and then suddenly sped up, or stopped while you still held the joystick. The speed now follows how far you push it. On phones, zoom and joystick also work at the same time.

- **A camera opened right after Camview plays its main stream.** It kept the low stream from Camview until you opened it a second time.

- **The detections list beside a camera no longer flickers when motion is shown in its filter.** It went blank for a moment every second.

- **Smaller fixes on phones.**
  - Fields with decimals, such as the detection confidences, show a keyboard with a decimal separator

## [2.4.7]

### After the update

- **Update the NVR plugin to 1.7.0.** Until then a deleted person's name can stay on someone still in front of a camera, picking a sound in Recordings still shows every sound, Metrics → Storage has no delete button, and the timeline marks only the first and last time a sound or sensor went off in an event.

### Added

- **Delete a camera's recordings from Metrics → Storage.** Once recording is off for a camera, its Mode shows off and the button at the end of its row deletes its recordings, and with **Delete events too** all its events, favorites included. The row shows the delete until it is done, also after a restart.

- **The timeline shows when motion, a sound, a sensor or a line crossing set in during an event.** Each one is a small dot where it began, also in the middle of a running event, and dots close together become one with a count. Hover a dot for what it was and when, click it to jump there. A click on a full event bar plays from where it began.

- **The detection trace lists an event's triggers.** Motion, sounds, sensors and line crossings, each with the times it went off.

- **STUN and TURN servers in Settings → Remote Access.** The new WebRTC card sets them without the config editor, and the apps use them too. A TURN server helps live view and two-way audio from outside when no direct path works, on mobile networks for example, and a share link can pass it on to its viewers. See [WebRTC](https://docs.cameraui.com/remote/#webrtc).

- **Unknown faces show their marks.** A face already filed under someone or only partly visible carries the exclamation mark in Faces, the tooltip names the reason. Groups and Ungrouped show how many of their faces are marked, so you see it before you assign. Ignored faces get the mark when they are only partly visible.

### Changed

- **AI search starts at a 40 % match score.** Min. Match Score starts lower and resets with each visit, like the search itself.

- **Logging starts in the Console.** The record button at the bottom right starts and stops it, debug entries included. The two switches under Settings → Appearance are gone.

### Fixed

- **The sound filter in Recordings works.** Picking gunshot, doorbell or another sound under Audio shows only those events, and new or running events no longer slip into a filtered list they don't match.

- **Switching between servers keeps the right account.** With a different username on each server, the app showed "User not exists" errors after the switch and recent events loaded late. This also happened after tapping a push from the other server or when returning from an instance.

- **Instances stay apart from your servers.** A push opens on its own server even with an instance active, and each server remembers its own active instance. The instance menu keeps the right name after a reload. An instance no longer touches the saved Face ID login of your server.

- **Cameras with `/`, `#`, `?` or `%` in their name work.** Opening such a camera showed an error, its settings could not be saved and removing it said the camera does not exist. In Home Assistant this needs the camera.ui integration 0.5.3.

- **The assistant's Usage counts every call.** Missing were the call before an approval or before the assistant opened a page for you, answers that failed or were stopped, and the short call that picks out facts to remember. Gemini models that think were estimated too cheap.

- **A deleted person's name goes away at once.** Someone still in front of a camera when you deleted them kept the name until they left. Events that started meanwhile and automations on the face sensor still saw it.

- **Dialogs fit the screen in the iPhone browser.** In Safari the top or bottom of a dialog was cut off, with buttons out of reach, and the event dialog hid the bottom of its timeline. Suggestion lists, the names when you assign a face for example, opened with a gap below the field.

- **Long menus stay on the screen.** A menu with many entries, the PTZ presets for example, scrolls instead of running past the screen edge, and long names are shortened instead of making the menu wider than the screen.

- **The camera stays in view when you turn the phone.** In the iPhone browser the camera page slid up after turning to landscape, and stayed off after turning back.

- **Updates no longer get stuck on "Another update is already in progress".** A restart in the middle of an update blocked every further update in Docker and the Home Assistant app. The fix comes with the next Docker image and Home Assistant app.

- **A security fix for share links.**

- **Smaller fixes in the interface.**
  - The recording bar on the timeline ends with the recording instead of running on for up to two minutes
  - The episode count in Recordings shows a + only when the episodes themselves reach the limit
  - Changed server addresses under Network take effect on save, not after the next restart

## [2.4.6]

### Added

- **Event dialogs have the detections view.** The switch sits next to the filter, on phones the dots under the timeline lead to it.

### Changed

- **Each camera keeps its own timeline filter.** A change on one camera no longer reaches the others, and the camera's event dialogs use the same filter. Camview over several cameras has a separate one. Cameras start at the default filter.

### Fixed

- **Smaller fixes on phones.**
  - The event dialog no longer cuts off the bottom of the timeline with the filter button and the view dots

## [2.4.5]

### Changed

- **Less detector load on cameras with object zones.** Movement outside every object zone, like traffic on the street in front of a driveway, no longer gets zoomed looks of its own.

- **Camera cards show when a picture updates.** A small spinner sits next to the picture's age while a new one is fetched or has just arrived.

### Fixed

- **Fewer phantom objects at the edge of a zoomed view.** Detection looks at cut-outs of the moving areas, and something cut off at the edge of one could be taken for a vehicle or a person and open an event. A cut-off view no longer starts an object, the first whole view does. The event trace marks such a box as cut off.

- **Leaving after standing still opens an event more reliably.** A parked car that drove off or a person who had waited and walked away could go unnoticed when they paused or turned right after starting off.

- **Smaller fixes in the interface.**
  - The bottom bar fades with the page when a camera opens or closes
  - A scrolled Home no longer jumps after closing a camera
  - The floating buttons no longer flash up when you return to a scrolled page
  - A camera card no longer keeps an old picture after you come back from another page
  - Cameras set to When viewed get new pictures while their card stays open
  - The picture age stays right when the server's clock differs from your device
  - Camera cards get a new picture right after a lost connection comes back

## [2.4.4]

- **Update the NVR plugin to 1.6.3.** Until then every camera keeps the shared storage limit, alarm sounds stay out of Recordings and Home, and the **Motion** and **Other sound** rows in **Filter recent events** have no effect.

### Added

- **Cameras can keep their own retention and storage limit.** Turn on **Own Storage Limits** in a camera's settings, the Camera Storage table in Metrics shows each camera's limits.

- **Home can show motion and other sounds per camera.** **Filter recent events** has new rows for **Motion** and **Other sound**, both off until you pick cameras. The rows **Sensor** and **Alarm sound** hide those per camera.

- **Discovered sensors can be hidden.** On the Sensors page the eye button hides a sensor you don't want to adopt, selection mode hides several at once. **Show hidden sensors** brings them back.

### Changed

- **Alarm sounds are listed like detections.** Glass breaking, screams, gunshots, alarms, sirens, smoke and car alarms and the doorbell show in Recordings and on Home without a filter, also from before the update.

- **The timeline filter picks pictures, the bars stay.** Every event keeps its bar, the filter decides which types get a picture and a card in the detections list. Motion and other sounds are off by default, alarm sounds and each sensor type have their own entry. Where pictures would overlap, a person or vehicle wins over a sensor, a sound or motion.

- **Filters follow your account.** The timeline filter and the Recordings filters are saved to your account and look the same on every device, search and time range are not saved. A timeline filter set before the update starts from the default once.

- **More sensors can send pushes: locks, garage doors, occupancy, switches, lights and power.** Pick them under **Notify for sensors** in a camera's settings. New cameras push for locks and garage doors by default.

### Fixed

- **Smaller fixes in the interface.**
  - The plugin page says when a plugin is starting or not running instead of showing empty tabs
  - The plugin and sensor settings of a camera say when there is nothing to set

## [2.4.3]

### Fixed

- **Cloudflare tunnels run on cloudflared 2026.10.4.** Cloudflare asked everyone with a tunnel to update, because older versions trust compromised certificates. go2rtc and NATS get the same fix.

- **Cameras added through the API reach the plugins named in the request right away.** HomeKit and other plugins only picked them up after a restart.

- **Smaller fixes on iPhone and iPad.**
  - Lists where you pick several entries, like the sources to record, no longer jump when you tap them

## [2.4.2]

### Changed

- **Password managers can fill in the 2FA code.** Apple's Passwords app and other password managers offer the code at sign-in. During setup, tap the QR code on the device that keeps your codes instead of scanning it.

- **Short detections no longer rush past in the Detections list.** During playback each entry plays for at least 5 seconds, so the list stops racing through one-second detections and you see what happened.

- **Hints on phones and tablets show on tap.** Tap a status icon or badge to see its hint, tap anywhere else to close it. Buttons no longer flash their hint when you tap them.

- **All snapshots come from one source.** Home Assistant, HomeKit, automations and the API now take the same source as the camera tiles: the one set to Use for snapshot, otherwise the lowest resolution stream. For sharper snapshots, turn on Use for snapshot for the main stream in the camera's sources.

### Fixed

- **Snapshots in Home Assistant and HomeKit no longer stay old.** With a new picture set to Regularly, the snapshot could be minutes or hours old. It now renews with the interval.

- **Smaller fixes in the interface.**
  - Camera pictures on Home are current as soon as you return to the app, not only after the next refresh

## [2.4.1]

- **Home Assistant: update the [integration](https://docs.cameraui.com/home-assistant/integration#install) to 0.5.1.** Until then a reload of the camera.ui panel still goes back to the last camera opened from a notification.

### Fixed

- **Reloading the camera.ui panel in Home Assistant keeps the page you were on.** A reload, pull to refresh in the Home Assistant app or the next app start went back to the last camera opened from a notification.

- **The camera.ui panel in the Home Assistant app on iPhone and iPad no longer freezes when you open a camera.** The camera page showed without its header and controls, and back on the start page the top and bottom bars were gone until you pulled to refresh.

## [2.4.0]

- **[Docker](https://docs.cameraui.com/install/docker#updating) and [Proxmox](https://docs.cameraui.com/install/proxmox#updating): pull the new image and add `stop_grace_period: 30s` to the camera.ui service in your compose file.** On Proxmox the compose file is in `/opt/cameraui` inside the container. Without the new image an update that does not start is not rolled back. Without the setting Docker stops camera.ui after 10 seconds, even if cameras and plugins need longer to shut down.

- **Home Assistant: update the [camera.ui apps](https://docs.cameraui.com/home-assistant/app#backups-and-updates) to 0.2.0 and the [integration](https://docs.cameraui.com/home-assistant/integration#install) to 0.5.0.** With the new apps an update that does not start is rolled back, and Home Assistant waits up to 30 seconds for camera.ui to shut down. The integration brings the Home Assistant fixes below and needs Home Assistant 2026.3 or newer, so update Home Assistant first.

- **camera.ui as a service on Linux or macOS: [update the launcher](https://docs.cameraui.com/install/linux#updating-the-launcher) with `sudo npm install -g camera.ui`, then run `sudo cameraui reinstall` once.** It keeps the home folder, user and worker setting of the installed service. Until then an update that does not start is not rolled back, and stopping the service can cut off cameras and plugins while they shut down.

- **Apple TV: the new app needs camera.ui 2.4.0 and the NVR plugin 1.6.0.** On an older server it shows which of the two to update instead of your cameras.

- **Network that filters outgoing traffic: allow TCP port 7844 for [Cloudflare tunnels](https://docs.cameraui.com/remote/cloudflare).** camera.ui now runs every tunnel variant over TCP, and a tunnel that cannot reach Cloudflare there stays offline. `cloudflaredProtocol: auto` in `camera.ui.yaml`, or `CAMERA_UI_CLOUDFLARED_PROTOCOL=auto` in Docker, brings back the old QUIC connection.

### Added

- **Cameras and detection plugins on different machines are easier to spot.** On the Workers page, a warning icon marks each camera whose frames go over the network to a detection plugin on another machine, its tooltip names the plugin and that machine. The Detection table in Metrics shows that traffic in a new **Network** column.

- **The detection benchmark shows how many detections the plugin works on at the same time**, in the new **In the plugin at once** row. At 1 the plugin takes one detection after the other, however many the **In flight** row shows.

- **The mobile apps say when the server or the NVR plugin is too old for them.** A notice names the version the app needs and the one installed, and **Got it** hides it for those versions. Switching to an older instance in the browser shows it too.

- **A server update that crashes on start is rolled back.** After three crashes the previous version starts again, and its log says which update failed and why.

- **Workers follow the main server to a new address without a new pairing code.** In the same network they find it by themselves within a few minutes, also after a move to another machine. Elsewhere, set the new address on the worker and restart it. The worker connects only if the same main server answers there.

- **The desktop app keeps the computer awake while it runs cameras or plugins as a worker.** **Keep Computer Awake** in the tray turns it off. If the computer sleeps anyway, the worker hands its work to the main server first and takes it back after waking.

- **The desktop app takes its mode from the command line, without the picker.** `--mode=runtime` runs the server, `--mode=worker` with `--master` and `--pairing-code` joins a main server, and `--mode=viewer-direct` with `--server` or `--mode=viewer-cloud` connects as a viewer. Started that way while it runs, the app switches over.

- **The Workers page shows what each worker is doing and where cameras and plugins run right now.** Each worker shows its state with the reason, when the main server takes over its work and which update it installs. The camera and plugin tables show where each one runs at the moment, offer only workers that can take it and apply changes when you click **Save**. Moving a plugin asks first, because files it keeps on the old machine, like downloaded models, stay there.

- **A new pairing code shows the main server's fingerprint**, which the worker logs when it pairs, and how long the code stays valid. If workers can't connect at all, for example because their port is taken, the Workers page says why.

- **Cameras and plugins can stay on their worker.** Turn off **Fallback** next to an assignment, and they wait for the worker instead of running on the main server while it is away. Useful when the main server could not carry the load.

- **Restoring a backup shows what it contains before anything changes.** The summary names the date, version, cameras, plugins and the accounts to sign in with afterwards, and the restore starts only after you confirm. The window then shows each plugin as it installs. Large archives upload in parts and continue after a dropped connection, and archives from the backup scheduler restore on the server without a download.

- **A restore can be undone** with **Undo restore** under Settings > Backup > **Last restore**. If the restored setup fails to start three times, camera.ui puts back the previous one on its own. Plugins the restore could not install can be retried or discarded there too.

- **A restore asks whether this server replaces the old one or runs next to it.** A replacement keeps working with your apps, the Apple TV and workers, a server next to it starts as a new one. After replacing a server from a 2.3 backup, install the certificate from Settings > System again on devices that trusted the old server.

- **After a restore, sign the server in to cameraui.com again** under Settings > Remote Access, then reconnect a licensed NVR in its settings.

- **A server moves to a new machine with a move code.** Create the code on the old server under Settings > Backup and enter it on the new one, on the welcome screen or under Settings > Backup. The new server fetches the backup over the network, and the old one keeps its cameras, plugins and workers stopped until you choose **Run here again** there or discard the move on the new server.

- **`cameraui backup` and `cameraui restore` work from the command line** on the machine the server runs on. A backup signs in with an admin API token or account, a restore with an admin account, and it shows the same summary and asks before anything changes. Both come with the updated `camera.ui` launcher, on bare metal update it with `npm install -g camera.ui`.

- **Scheduled backups catch up and report failures.** A run missed while the server was off follows after the next start, and a failed run sends a notification to admins that opens the backup page. In a destination of your own each server writes into its own subfolder, and a share that is not mounted stays empty instead of filling its mount point.

- **Admins get a notification when a worker goes offline, remote access is down or an update fails.** A worker with cameras or plugins counts after two minutes offline, remote access after ten minutes down, and both report again when they are back. Tapping opens the Workers page, Settings > Remote Access or the Updates page, and each one has its own switch under Settings > Notifications.

- **Live view plays MJPEG cameras.** The browser, the mobile apps and the Apple TV app show the picture as the camera sends it, without transcoding, and play the camera's sound alongside.

- **MJPEG cameras record.** The pictures are stored as the camera sends them and play back in the browser, the mobile apps and the Apple TV app. That needs several times the storage of H.264, pictures over 2040 pixels wide or high are cropped, and exports come out as H.264.

- **The browser can sign in through Authelia, Authentik, oauth2-proxy or another login proxy.** camera.ui takes the username from a header such as `Remote-User` and skips its own login form. The account has to exist in camera.ui with exactly that name. It is set up with a `proxyAuth` block in `camera.ui.yaml`, the docs page Sign-in through a proxy has the details.

- **An event can be deleted from its card, with or without its video.** **Delete event** removes only the event. **Delete recording** also removes the video around it by the minute, so other events in those minutes go too. Both are for admins.

- **Episodes also form without an AI provider.** They get a title with the places and the recognized names instead of a story, and need a face or plate recognized on both cameras or a walk, on the floor plan or learned, that fits the time in between.

- **Combine several picks in one search.** Pick people or vehicles in several pictures, also on different tiles in Camview, and Find lists the matches of all of them, each card marked with the pick it came from. **Show all in Recordings** takes every pick along.

- **Press and hold a picture to find what is in it.** With a finger or the mouse, it freezes the picture from any view and opens Find. **Continue** on the picture or Esc lets it play on, F opens and closes Find.

- **Detections below the picture and on phones.** The timeline bar below the picture and in fullscreen shows Detections as a row of cards, switched at its top left. On phones, swipe sideways on the timeline or tap the dots at its bottom to change the view.

- **Text alerts are listed under Settings > Assistant.** The menu of each one pauses or deletes it, or picks the model that checks its pictures. Needs the NVR plugin update.

### Changed

- **Find this object lives in the timeline.** Its matches show in a third timeline view, **Find**, next to Timeline and Detections, instead of below or beside the player. While Find is open, a tap on a picture freezes it and picks the person or vehicle there, outlines show what else can be picked, and every further tap adds a pick. Scrubbing moves a frozen picture to the new moment. In Camview the grid's timeline or F opens Find, and tiles of cameras without object detection say so.

- **Settings with a switch look the same on every page**, in the settings, the camera drawer, plugin settings, dialogs and automations. The titles are easier to read in dark mode.

- **Phones in landscape use the height better.** The camera page shows the timeline beside the camera and the recordings in the sheet, Camview puts the timeline beside the grid, and the Assistant hides its suggestions so the greeting and the input fit.

- **The interface reacts faster.** Scrolling recordings and training pictures, scrubbing the timeline, opening and swiping notifications, hovering camera cards, zooming into a live picture and dragging zones take far less work in the browser, which shows most on phones and slower computers. Faces opens large groups faster, and a long assistant answer no longer slows down while it arrives.

- **The timeline strip no longer covers the picture.** On mid-size screens it opens below the picture, which gets a little smaller when space runs short, and follows the light or dark theme there. In fullscreen it stays over the picture.

- **The assistant costs less with Claude.** Claude now keeps the conversation and the tool results of an answer in its cache too, not only the instructions, so every further step of an answer is cheaper. The cost estimate includes what writing that cache costs.

- **The assistant says in plain words why an answer failed**, for example that the provider is overloaded, the rate limit is reached or the API key was rejected, instead of showing the provider's raw error.

- **The Faces view shows on a person's card when pictures need a look.** Without opening the person, a badge and a count flag unclear pictures, copies, pictures filed under two people and pictures recognition can't link to the others, in red when one of them hurts recognition. Fewer than the recommended 10 pictures turn the picture count yellow.

- **A person in the Faces view opens right away.** Their pictures follow in batches instead of all at once, and pictures that are still loading show a spinner.

- **Correcting a person warns about the picture.** The dialog shows how sure the detection was and says when the face is unclear, only partly visible or already filed under someone else. An unclear face only gets its name changed and no longer trains the person.

- **Hover previews start sooner.** The first picture shows as soon as it arrives and the rest follows while it plays. Episode previews load all cameras at once, and on a phone the preview starts right after the long press. Cameras that record only a 4K stream show fewer pictures and load faster.

- **Pictures on recordings, the home page and the timeline show sooner.** A card loads its cover first and the rest after it, and an open page no longer downloads pictures of events it does not show.

- **The detection trace opens at the chosen moment right away and steps through frames without waiting.** The next frames load ahead and the frame strip fills faster. The episode trace loads its details and pictures at the same time.

- **Camview and the Home Assistant view card follow each camera's activity mode.** A camera set to Standby or Activity no longer streams nonstop there. The Camview control still sets one mode for the whole view and switches back to **Per camera**, and the view card has an `activity_mode` option for the same.

- **Standby cameras stay asleep when you open them.** The stream starts when you click the video and stops a few seconds after the picture appears or after your last click. Talking, PTZ, fullscreen, picture-in-picture and open player menus keep it running.

- **Battery cameras added through a plugin can sleep.** They start without hot mode, take new pictures only on request, open live view on a tap and record in ad-hoc mode. Doorbells are added as doorbells. Cameras you already added keep their settings.

- **The training editor can hide all boxes.** `H` or the eye button hides every box and outline so the picture underneath shows. While you draw or move a box, the other boxes and labels fade out.

- **camera.ui loads faster on slow connections.** The first page downloads about a fifth of what it did, and over remote access event lists and timelines load in less than half the time. Data over a Cloudflare tunnel is now compressed as well, an unchanged camera picture is not downloaded again after a reconnect, live view starts sooner, and after an update the browser loads only the parts of the interface that changed.

- **On a slow connection the app stays responsive while the home page, hover previews and the detection trace load their pictures.** Buttons and other views no longer wait for them.

- **Object detection needs less CPU per camera.** Camera pages in the browser also use less CPU and data while cameras detect.

- **Snapshots arrive sooner.** Cameras whose plugin takes no pictures itself, such as Tuya, ONVIF and Wyze, get theirs up to 3.5 s sooner. Viewers asking at the same time share one picture instead of waiting in line. On a camera with several sources, a slow one no longer holds up the snapshots of the others.

- **Update all skips the server when a worker fails to update**, so the worker that failed stays connected, and the plugins it stopped for the server start again. Update all and updating the server on its own name the workers that would no longer connect and ask first, Home Assistant shows that reason and leaves the server as it is. The Updates page says when a server update needs a newer Node.js, and a worker on an older Node.js refuses the update and says why.

- **A server update that does not fit on the disk stops before it starts.** It needs about 2 GB free, on workers too, and the message says how much is left. Plugins keep running. A disk that fills up during the install anyway is named in the error instead of only "npm install failed".

- **A camera's Plugins tab shows which plugins and sensors are not running.** They are greyed out, and the tooltip says why and on which machine.

- **Worker updates show how they ended.** The Updates page counts an update as done once the worker runs the new version and shows why one failed or was rolled back, also when the main server restarted in between. A worker can't be restarted while it updates.

- **Workers start faster.** A worker loads only its own part of camera.ui. On Windows the first start after an install or update took close to a minute and now takes about 12 seconds.

- **Updating a plugin on a worker costs one short restart.** The worker installs the new version next to the running one and switches once it is ready. Python packages that did not change stay installed.

- **Home Assistant users without admin rights get their own camera.ui account in the panel.** Only Home Assistant admins are signed in as the master. Everyone else gets an account with the user role named `ha-` plus their Home Assistant username, which is signed out once Home Assistant removes or disables that user.

- **Unlimited viewers on a share means up to 50 at a time.** Anyone beyond that sees **Maximum number of viewers reached** and gets in once a seat is free.

- **The Apple TV app checks the server's certificate.** When it does not match, the app refuses the connection and the status shows Certificate changed.

- **The desktop app no longer warns again when your server renews its certificate.** Other websites open in your browser, and on macOS closing the window only hides it, so desktop notifications keep coming until you quit.

- **On phones and tablets, live streams stop as soon as the app or tab goes to the background**, picture-in-picture excepted. A desktop tab keeps them for 30 seconds.

- **Security improvements in the mobile apps.**

- **Live view stops for cameras you scroll past.** A player out of view for about 10 seconds stops, keeps its last picture and starts again when you scroll back. Picture-in-picture, talking, PTZ, fullscreen and open player menus keep it running.

- **Turning off cloud access also stops share links.** The share dialog says so while cloud access is off.

- **camera.ui takes a visitor's address from a reverse proxy only when the proxy runs on the same machine or is listed under [`trustedProxies`](https://docs.cameraui.com/remote/reverse-proxy#proxy-on-another-machine).** Add a proxy on another machine in `camera.ui.yaml` or as `CAMERA_UI_TRUSTED_PROXIES` in Docker, otherwise every visitor shows up with the proxy's address.

- **Each signed-in browser, app or API token has a limit on open live streams and tabs.** Past it, new connections wait until others close. Home Assistant dashboards share the limit of the integration's token, a viewer token gives them a second one.

- **Server addresses no longer lists Podman, VirtualBox, VMware or Kubernetes networks**, and the server certificate leaves them out too. VPN addresses such as WireGuard stay.

- **A new server address is in the server certificate right away.** Until a restart, devices on that address got a certificate warning. A renewed certificate also applies without a restart.

- **The mobile apps open faster after the phone closed them.** They go straight to your last server instead of loading the cloud page first, and a tapped notification for that server opens right away. Replies over the internet arrive compressed.

- **The actions on a camera push are reworked.** Two instead of three: mute this camera or all cameras on this phone for an hour. Needs the NVR plugin 1.6.0.

- **Alerts about a cloud sign-in, a full disk or the license open the page where you fix it.** The server's cloud sign-in alert opens Settings > Remote Access, the NVR plugin's alerts open Settings > Recordings. Needs the NVR plugin 1.6.0.

- **Settings > Recordings and Metrics say when recording paused because the storage path can't be reached.** Needs the NVR plugin 1.6.0.

- **The server needs less CPU.** It collects system metrics only while someone has Metrics open, preloaded cameras cost less, watching a camera with two-way audio from several places no longer starts an audio converter, cameras with AAC audio no longer get it converted to AAC again, and most MJPEG cameras no longer have every picture encoded again for detection or HomeKit.

- **The camera.ui panel and the dashboard cards in Home Assistant load faster on slow connections.** Home Assistant passes camera.ui's compressed replies through instead of unpacking them. The cards download about a quarter of what they did.

- **Backups are encrypted** with the backup key of their server, downloaded and scheduled ones alike. The same server restores them without asking, another one asks for the key or the key file. Unencrypted `.tar.gz` archives restore as before.

- **The backup download shows its progress**, and the Backup page and Settings > System say when the last backup was made.

- **A restore installs each plugin in a version that runs on this camera.ui.** The summary names plugins that get another version, cannot be installed, do not run on this system or ran on a worker, and the folders the backup left out with their size.

- **The Apple TV app needs much less bandwidth.** The Home preview plays the camera's low-resolution stream, and tiles without sound fetch no audio. Event pictures load only the one on screen, a muted or fast recording skips its sound, the live stream rests while you watch a recording, and today's timeline updates without reloading the whole day.

- **New Proxmox containers get 32 GB of disk instead of 16 GB, and their compose file already sets `stop_grace_period`.**

- **Smaller changes in the interface.**
  - Playing through Detections switches to live after the newest detection
  - Text alert hits come only as a push
  - The download of a long event holds the 10 minutes around the selected frame
  - Many small improvements, on phones too

### Fixed

- **Cameras that detect motion and objects themselves need much less CPU and GPU during events.** Without a detection plugin camera.ui no longer decodes their video for nothing, and with an object assist the video analysis stops when the event ends instead of running until the next one. The event picture comes from the smaller stream when it is wide enough, so an 8K camera no longer decodes its main stream for it.

- **After camera.ui starts, every camera records its events.** A camera that came up in the same moment as the NVR plugin sent it no events, so with event or ad-hoc recording it recorded nothing and had no events in Recordings until the next restart. Zones and detection settings saved while a camera starts now apply too.

- **Events no longer run for hours after the person, animal or vehicle has left.** When the analysis skipped a few seconds right as it walked out of the picture, the event stayed open and kept recording.

- **The assistant shows a cost for Claude Sonnet 5.5, Claude Haiku 5.5, GPT-6.1 Sol and GPT Chat Latest**, with the higher Haiku 5.5 price for very long prompts. A Pro or Mini model without its own price no longer shows the price of the plain model.

- **An assistant conversation that grew too long for the model starts over with less history** instead of ending with an error.

- **The assistant no longer gets more expensive after it opens a page or you answer a confirmation.** The rest of that answer cost up to two thirds more than a normal step.

- **The assistant no longer stops with an error on newer Claude models like Haiku 5.5.** When Claude wrote a short note before it used a tool, the next step was rejected and the answer broke off.

- **Settings > Assistant shows the tools while shell commands are off.** The list stayed empty with "No tools registered yet."

- **Pushes from a scheduled prompt or Ask the assistant fit on the lock screen.** As **Push notification** the answer comes as two short sentences without markdown. With **Push and conversation** the push carries the opening sentence and the full answer is in the conversation.

- **Verifying a training frame no longer fails when a detection reaches past the picture edge.** Such boxes are now cut at the edge, and frames the cloud refused to take for it can be submitted again.

- **The training editor shows the boxes of the same camera's previous image**, so switching between cameras no longer mixes them up. Where an unsure detection matched one of those boxes, both showed and **Take over all of them** added the object twice.

- **The episode timeline stops while the video loads.** It ran on over a black picture while a camera was still loading, at the switch to the next moment or after a stall. A camera with no recording there or failed playback now says so instead of staying black.

- **Scrubbing in an episode lands where you let go.** After a switch to the next moment it could run on past that point, and a cancelled touch jumped back to the start.

- **Pausing no longer moves the time back** in episodes and the detection trace, and after skipping 30 s in a recording the timeline waits for the picture.

- **HomeKit recordings from the desktop app have sound, and the HomeKit plugin no longer takes about 1.3 GB of memory per camera.** This hit cameras whose audio camera.ui converts. Live audio in Home no longer plays as noise either.

- **The timeline shows every event in busy hours.** Zoomed out on a wide screen it no longer reloads all the time.

- **AI search shows every match, and the filters narrow it.** Scrolling loads further matches. A segment is searched by the closest view of each person instead of the first, often distant one, and a second person is no longer left out, also when they join later or one of them stands still.

- **Older episodes load while scrolling**, and episode links from pushes and the assistant open episodes of any age.

- **The recordings search on a camera page waits until you stop typing.** Its date and confidence filters also find older events.

- **Scrubbing on a slow connection no longer freezes.** Pictures follow the timeline while you drag and the last one shows right after you let go, in the multi-camera view too. At the deepest zoom a lighter picture stands in while you drag.

- **The timeline follows a new drag right after you let go.** If you dragged again while the recording was still loading, the time stood still and jumped back to where you had let go.

- **Scrubbing quickly into the past no longer shows "No recording" while the timeline is still loading.** The picture shows a spinner until the recording is there, and "No recording" only comes up where there is none.

- **Enlarging a camera in Camview and going back no longer throws Detections and scrubbing off.** The strip stays on the same moment instead of jumping to another card, the timeline no longer reloads, and the other tiles keep their picture instead of going live.

- **In Camview the timeline keeps running through stretches without recordings.** Before, it stopped when playback started where none of the cameras had recorded.

- **Recordings play their sound on iPhone and iPad**, in Safari and in the Home Assistant app, also with the ringer switch off.

- **The timeline no longer misses events while one is just starting.** Now and then, in Camview for example, it stopped loading the events around that moment.

- **The timeline no longer sticks and shakes at the widest zoom.** Scrolling back into the past held at one spot and shook instead of moving on, and scrubbing there felt sluggish.

- **The Home Assistant media browser lists every recording of a day**, also when the day starts during a running event.

- **No more trace and search buttons that fail for users.** Accounts without admin rights no longer see the detection and episode trace, Find this object or Search by picture.

- **Accounts without admin rights see detections and sensor states.** Detection boxes and icons in the live view, sensor shortcuts and the floor plan show them too. Switching sensors stays with admins, and on a phone only admins see a camera's Shares tab.

- **The live view, camera pictures and sensor shortcuts no longer stay empty or stuck until a reload** when loading a camera or its sensors failed once, on a shaky connection say. They fill in on their own, cards on the home page get new pictures again, and switching cameras no longer leaves sensor updates running in the background.

- **Episodes without footage no longer pile up at the end of Recordings.** With **Only with recording** on they are hidden like events without footage, and the count matches the list.

- **The activity mode from a camera's settings now applies.** The camera page and the Home Assistant camera card start in it, and small previews stay on. In activity mode the first motion starts the stream.

- **Cameras in activity mode start on motion again in Camview with detections turned off**, and while you rearrange the view.

- **Security fixes for accounts with the user role and for download links.**

- **Paired workers get only the access they need.**

- **Live view works for cameras with &, #, + or % in their name.**

- **Recordings on a Standby camera are no longer covered by "Stream paused"**, and their controls and timeline show again.

- **Restarting or updating a plugin no longer holds up detection for up to 30 seconds.** Detections already under way finish before it stops, and cameras and sensors respond again as soon as it is back.

- **Views and commands that need a stopped plugin, or a feature the plugin lacks, show an error within seconds.** A light or switch command to a stopped plugin fails after about 3.5 s instead of up to 15 s. A command that fails on the device is no longer sent up to four times.

- **The app no longer reconnects during long bursts of updates on a slow connection.** What you open or click while the connection drops for a moment goes through once it is back, instead of failing after a wait. A change you make while camera.ui has no connection to the server at all fails right away with "Not connected. Nothing was sent." instead of going out later, possibly to another server after a switch.

- **The "Syncing..." banner no longer stays after you return to a tab.** It could stay for many minutes or until a reload, although the connection was fine again.

- **The browser shows the update notice when camera.ui opens on a page other than the start page.** That happens from a bookmark or a notification, for example, and until now only the start page looked for a new version.

- **Live view no longer restarts every few seconds on a slow remote connection.** This hit cameras with a long keyframe interval or a high bitrate, also after falling back from WebRTC. Only a live view whose connection cannot keep up at all is stopped, after about 15 seconds.

- **A stalled or sleeping browser or app no longer fills up the server's memory.** It is disconnected and reconnects by itself.

- **Workers no longer drop frames or lose their link to the main server under heavy frame traffic.** If that link crashes on the main server, workers reconnect within about a second instead of about four. Pairing or removing a worker also interrupts the others for a shorter time. Plugins on the workers then catch up on sensor and camera states that changed in between, and send the changes of their own sensors that didn't get through.

- **A removed worker that keeps running no longer floods the logs.** It waits quietly for a new pairing code. One that was offline during the removal logs the rejection once and then about one line a minute.

- **A worker no longer stops when it can't pair.** One that starts before the main server keeps trying until it is reachable. Without a code, or with a code the main server refused, it keeps running, stays healthy in Docker and pairs once a new code is in `camera.ui.yaml`. A code left in compose or the Home Assistant app options after pairing is never sent again.

- **A repeated log line that is summed up later now says when it last came.** A connection error from before a reconnect no longer looks like a new one.

- **Plugins and cameras on a worker keep running when the main server restarts, updates or crashes.** Once it is back, they carry on without a restart and detection keeps its loaded models. Older versions of Go plugins like Reolink restart once instead. If the main server stays away, the worker stops them after about 20 seconds, and the main server runs them itself only after 25 seconds, so nothing runs twice.

- **Plugin settings saved on a worker while the main server is away are no longer lost.** The main server takes them once it is back, also when the plugin was stopped in between. If the plugin saved newer settings on another machine meanwhile, the older change is dropped and the log says so.

- **Two machines that share one worker's identity no longer run the same plugins and cameras.** This can happen after copying a worker or restoring a backup. The main server stops the work on both and logs which worker it is. Remove that worker and pair one of them again. To replace a worker that is still online, name it under **Replaces** when you create the pairing code.

- **Moving a plugin or camera to another machine no longer runs it twice for a moment.** The new machine starts it once the old one has stopped it.

- **Reolink cameras and Eufy cameras over P2P show video when their plugin runs on a worker.** Until now they connected but had no live view, recording or detection. The worker sends their video to the main server, nothing has to be opened on the worker for it.

- **Stopping, restarting or updating camera.ui lets cameras and plugins finish first.** They get a few seconds to save, and nothing they started keeps running after the server is gone, also after a crash. The log file now keeps its last lines before the stop.

- **camera.ui installed as a Windows service starts again.** The service ran, but the server in it never came up.

- **A plugin install on a worker that fails or gets cut off keeps the previous version running**, and uninstalling a plugin removes it from its worker as well.

- **Python plugins on a worker no longer start over while they install their packages.** A first start with large packages was cut off after 45 seconds and began again.

- **A Python plugin whose setup failed sets itself up again on the next start.** A half-built environment counted as installed, and the plugin kept failing.

- **Installing plugins and updating camera.ui work again on Windows without the desktop app.** On the main server and on workers npm failed right at the start.

- **Installing or restarting a worker no longer waits five minutes for a UI it doesn't have.** It finishes once the worker is connected to the main server, or says that the pairing snippet is still missing. `cameraui status` shows whether the worker runs and reaches the main server.

- **Workers recover from more problems on their own.** A worker notices a dead link to the main server within about 15 seconds instead of up to 4 minutes, keeps running when its connection service crashes and no longer goes offline while it unpacks a large plugin. A plugin or camera that keeps crashing there restarts after 2, 5 and 10 seconds, up to once a minute, and the desktop app no longer gives up on a worker after five failed starts.

- **Events no longer lose parts, faces or pictures when the NVR plugin is slow or restarts quickly during an event.**

- **Event pictures of Tuya, ONVIF, Wyze and other cameras whose plugin takes no pictures itself show the moment of the event**, not up to 3.5 s later. After a quiet period, a new event on any camera no longer gets a picture from minutes earlier.

- **A face too small to recognize no longer shows the name of someone seen earlier in the same spot.** Faces far from the camera could pick up the name of a person who had stood there minutes before, even in an earlier event.

- **One person's profile picture no longer gives other people that name.** A strong profile or a view from above among someone's pictures can look more like other people's profiles than like that person, and faces of others got the name. Such a picture stays with the person, the Faces view marks it, and recognition leaves it out.

- **Face names stay with the right person.** When two people are close together, a name no longer jumps from one to the other, and after people cross or the camera loses sight of someone for a moment, it no longer stays on the wrong person. Until a new picture of the face confirms the name, it is hidden.

- **Restoring an ignored face brings it back.** It shows up again under Unknown Faces instead of vanishing. Needs the NVR plugin update.

- **An event shows each person once.** Someone the camera keeps losing and finding again no longer fills the card with a row of unknown faces and a count like +20.

- **A segment ends when the person was last seen.** After a recognized face it ran on for about five more seconds, with a classifier plugin (bird species, for example) until the motion ended. A species named earlier no longer shows up again in later segments of the same event.

- **People moving around in one place stay in the event.** Someone who keeps leaving their spot and coming back counts as moving, small movements while sitting or standing do not, and the event no longer breaks into pieces. When people walk out of the picture, the event ends with them instead of running on for up to a minute.

- **A parked car no longer keeps an event running for minutes.** When the camera lost it for a moment and found it again slightly off, it counted as a second car on the move. In the same way someone moving around in one place or getting up after a long sit stays the same person instead of arriving again.

- **People far from the camera disappear less often.** Detection no longer checks the whole picture on a fixed rhythm, which lost small people for a moment about once a second. It checks the whole picture when movement starts, after a PTZ move, and when the camera itself reports motion or an object.

- **Lines no longer report a crossing for something standing on them.** A parked car or a false detection at night could trigger a line while it stood still. A crossing now counts once the object is clearly on the other side.

- **Event pictures and snapshots no longer come from a damaged frame.** After a lost packet they could show a smeared or grey picture.

- **The iOS and Apple TV apps no longer drop their connection when several large replies arrive at once**, while scrubbing several cameras for example.

- **Signing out a device or taking away admin rights takes effect at once.**

- **Shared camera links keep playing and stop on time.** The viewer reconnects by itself, several people on one link no longer cut each other off, and picture-in-picture keeps running when the recipient switches away. A wrong code, an ended share and a full share each get their own message.

- **A Cloudflare tunnel with a wrong token no longer restarts forever.** Settings > Remote Access shows why the tunnel failed, and restarts after a crash slow down step by step. A cloudflared `config.yml` on the host no longer takes over Quick and token tunnels.

- **Remote access starts on networks that block some outside services.** Tunnels and the custom domain stayed off, and signing in to cameraui.com could hang.

- **A custom domain reaches the apps as soon as its name resolves publicly.** It stayed unused until a restart when camera.ui started before the internet connection or the reverse proxy, or behind a router without hairpin NAT.

- **camera.ui Cloud comes back faster after the server's internet connection drops.** The server reconnects within seconds, apps no longer wait on a tunnel that has died, and remote access starts right after a restart.

- **The server keeps its certificate authority when its certificate is renewed**, so devices that installed camera.ui's certificate keep trusting it. The server certificate is renewed 30 days before it expires.

- **The live view says when a stream fails instead of spinning.** The player shows the reason, a frozen picture gets a spinner and reconnects after 15 seconds, and failed streams retry with growing pauses.

- **Live view over MSE no longer freezes on cameras with a long keyframe interval.** Such cameras lost up to three quarters of their frames and stood still for seconds at a time.

- **Live streams restart right after the computer wakes or the network changes**, and live view in the Home Assistant panel and over slow remote connections no longer hangs on connecting.

- **Talking through a camera sounds clean while others watch.** Silent viewers pulled the voice down and distorted it, and on cameras with two-way audio a new viewer no longer interrupts the picture for everyone.

- **camera.ui keeps track of its connection more reliably.** A device signed out from elsewhere shows the sign-in page instead of retrying.

- **Recordings keep playing after a pause or a connection drop.** Resuming after a long pause, a slow first start and a short network drop continue at the right spot, and a paused recording no longer starts by itself.

- **Two people editing the floor plan no longer overwrite each other unnoticed.** camera.ui shows when the plan changed on another device and asks before saving over it.

- **Plugin settings no longer spin for minutes when a plugin is slow.** They show the error at once and fill in when the plugin answers. The admin terminal survives a short connection drop without opening a second shell.

- **camera.ui offers the reload after an update on plain http or with an untrusted certificate too**, and opening camera.ui through cloud.cameraui.com no longer leaves a blank page when the cloud is slow to answer.

- **Updates no longer leave the old interface files behind**, about 7 MB per release, and a restart no longer writes them all again.

- **The desktop app keeps its connection while minimized, after sleep and when the server is away.** It no longer reconnects every few minutes in the tray, reconnects at once after sleep, and shows an offline page that reloads by itself instead of a blank window.

- **The mobile apps switch to the direct connection when you get home**, also after moving between Wi-Fi networks, turning on a VPN to your home network or reopening the app. Downloads and uploads in the apps arrive complete, and the iOS app connects to servers over plain http by name. A reverse proxy entered as [Local address](https://docs.cameraui.com/remote/reverse-proxy#telling-camera-ui-about-the-address) has to let `OPTIONS` requests and camera.ui's `Access-Control-*` headers through for that.

- **Large exports and backups no longer close the iOS and Android apps at home.** Over the local network the apps write the file in small pieces instead of holding all of it in memory, and downloaded files no longer pile up in the phone's storage. In the browser, exports and backups start in the download bar right away. Cancelling the share sheet no longer shows an error.

- **A camera page on an iPhone or iPad no longer slides down after you turn the device or switch apps.** An empty band showed at the top and the video went black, in the Home Assistant app too.

- **The desktop app on Linux no longer waits without a window.** It hung on its splash screen when it ran from an unpacked AppImage or folder, and on Wayland desktops without graphics acceleration, such as GNOME in a virtual machine, the first start often never showed the picker for how to use the app.

- **The desktop app no longer brings back the old mode when you switch while it is still starting.** The picker stays open, and no error about the old connection shows up half a minute later.

- **The desktop app asks again when a server certificate you trusted earlier has expired.**

- **The Android app checks server certificates more strictly.**

- **The Top Shelf of the Apple TV app fills in when the saved server address does not answer**, and its pictures no longer pile up.

- **Home Assistant no longer misses the end of a detection when the connection to camera.ui drops**, and the camera.ui cards keep working while camera.ui is offline or restarting. The panel keeps working after a password change or Logout all.

- **Two camera.ui servers in one Home Assistant no longer mix up their entities.** Connection changes and new sensors of one server showed up on the other.

- **Home Assistant backups no longer contain camera.ui's own backups.** The Home Assistant app leaves out scheduled camera.ui archives and unfinished restore uploads.

- **The camera.ui worker app in Home Assistant no longer starts its own mDNS service.** Next to the camera.ui app on the same machine both kept renaming their host name. Turn on **Internal mDNS** in its options only if a plugin on that worker needs it.

- **The Apple TV app recovers from network drops and shows Signed out when the server no longer accepts its sign-in.** Playback continues where it stopped, a connection that died silently is noticed within a minute, and at home the app keeps the local address.

- **A Cloudflare tunnel no longer freezes for all remote viewers when one of them stops reading**, a locked phone with several live tiles open for example. It also carries about twice as much data at once.

- **A broken named Cloudflare tunnel no longer interrupts remote access every ten minutes.** camera.ui still covers it with a Quick Tunnel and retries your tunnel after ten minutes, then less and less often, up to every four hours.

- **After signing out of your camera.ui account or losing access to a shared server, the mobile apps go back to the camera.ui Cloud sign-in or server list** instead of trying to reconnect.

- **The desktop app stays on the page you had open when its server restarts.**

- **Logged in users and Active sessions no longer list sign-ins that have run out**, and the iOS app keeps one sign-in per device.

- **Clips in the Home Assistant media browser start sooner and keep playing for everyone.** Seeking in one no longer stops the export for all other viewers, an exported clip plays without asking camera.ui again, and on days with more than 600 events the older clips play too. Live video through Home Assistant needs less CPU.

- **The assistant can delete things such as a worker.** The request failed with "Body cannot be empty".

- **Workers connect reliably to camera.ui on a Mac.** camera.ui could pick an internal port that another app already used, and workers then could not connect until the next restart.

- **`cameraui --worker install` works with only the pairing snippet in `camera.ui.yaml`.** Without a `port` line in the file, the service install stopped with an error.

- **`sudo cameraui install --user <name>` works when that user does not exist yet.** The home folder ended up under `/root` and the service restarted over and over.

- **A worker without a name in `camera.ui.yaml` pairs under its computer's name.** The main server refused it and the pairing code was used up.

- **The desktop app can be paired as a worker when the main server's address has no port.** It tried the wrong port and the pairing failed.

- **Automation webhooks and geofence calls without a body start their automation.** camera.ui answered them with 400, and so did a worker update from the assistant.

- **Restoring a backup no longer deletes recordings.** Recordings in the default folder and every other folder with a `.backupignore` stay as they are.

- **Restoring a backup from the setup screen restarts the server.** Nothing happened until a manual restart, so it looked like the upload had failed.

- **Cameras survive a restore while their plugin is still being installed.** A restore on a fresh install deleted one camera per plugin, and a plugin that failed to install took the HomeKit and detection settings of its cameras with it. A failed plugin is now retried at every start.

- **Uninstalling a plugin removes all of its cameras.** Only the first one went, the others stayed behind without a plugin. Disabling a plugin no longer deletes one of its cameras at every start.

- **A backup from a newer camera.ui or with a damaged database is rejected before anything changes.** camera.ui used to restore it and then fail to start. For a newer backup the message names the version to update to first.

- **A backup from the desktop app no longer moves the server to port 3543.** Ports, addresses and environment values that belong to the old machine, such as the Home Assistant ingress port, are reset, and the summary lists each one.

- **Manual backups no longer contain the scheduled ones.** With the default destination, every manual backup carried all archives the scheduler kept.

- **Backups need about half the free space.** camera.ui packs them in its home folder straight from its data instead of copying everything to the system's temp folder first. A backup that does not fit says how much space it needs, and a failed one leaves nothing behind.

- **A backup from the Home Assistant app no longer brings the `homeassistant` account to other servers.** That account signs in only inside Home Assistant. When it was the only master, nobody could sign in on the new server. Now an `admin` account from the backup becomes the master and keeps its password, without one camera.ui creates `admin` like on a new install.

- **Workers can connect again when their port failed to open once.** They could not connect until the next restart.

- **Planned restarts no longer stop camera.ui.** Several restores or updates in a row made it give up when it ran without a service manager. Only crashes count now.

- **`cameraui install` no longer touches `/etc/sudoers`.** The entry it added never worked and was not needed, so there is no warning on systems without sudo any more.

- **The notification settings name every system notification in German too.** Cloud sign-in, incompatible plugins and app and worker updates were listed in English.

- **Pages with recordings data catch up when the NVR plugin restarts.** Storage under Metrics and Faces stayed empty until you reloaded the page, new events stopped showing up live, and playback stopped with "No recording". Playback now waits and goes on where it was, and Faces says when the NVR plugin is not running.

- **Many smaller fixes in the interface and on phones.** For example, a camera alone in a larger Camview grid can be enlarged, discovered cameras of a plugin stay in the list after you add or delete one, and dialogs no longer sit under the home indicator.

## [2.3.0]

**Update the NVR plugin to 1.5.0 together with camera.ui.** Finding objects and the vehicle filter come with it. Until then a search from the player fails.

**Update your AI backend together with camera.ui.** Tracking then keeps following a person or vehicle through uncertain moments.

**To find people without a visible face and to see the outline of what you click, pick the updated AI backend (CoreML, OpenVINO, ONNX or NCNN) as Person Re-ID and as Segmentation** in each camera's Plugins tab under Detection. Until then a person is found only by the face, and the clicked object gets a box.

**Stuck on "Cannot reach your home server" behind Pangolin, Authelia or another login proxy? Clear the browser's site data for camera.ui after the update, then open it again.** The proxy then asks for its login and the new version loads.

### Added

- **Find a person or a vehicle from the player.** Pause a recording or the live picture, click a person or a vehicle, and the moments that show it are listed right there, the timeline marks only those: people by name, face and clothing, vehicles by their plate and their look, each moment once. A slider sets how close a match has to be, and the clicked object shows its outline. Works in live view, in recordings and in episodes.

- **Filter recordings by vehicle color and type.** Under Vehicles in the filters or through Ask the assistant, older recordings included. The color is read from the picture and can be wrong.

- **Search recordings by picture.** Drop a picture of a person or a vehicle on the recordings page, or choose one, and click the one you mean.

- **Try person re-ID and segmentation.** The AI backend's plugin page has a tab for each: find people who look like the one in a picture, or see every person, vehicle and animal in it outlined.

- **Reset a forgotten master password.** Create an empty file named `reset-password` in camera.ui's `volume` folder and restart camera.ui. The master then signs in with the password `admin` and sets a new one, two-factor authentication is off. The docs list the folder for each install under **I can't sign in**.

### Changed

- **One search field in the recordings filters.** Search, AI Search, Ask the assistant and the new picture search share one field, the buttons above it switch between them.

- **Resize the player on the camera page.** Drag the handle between the player and the tabs below to make room for the recordings or for the picture. The split is kept, a double-click on the handle resets it.

- **Tracking holds through uncertain moments.** Detections below your confidence now reach camera.ui too. They only keep following a person or vehicle that is already tracked, so someone half hidden behind a car stays the same person. Events, notifications and sensors still start only above your confidence.

- **The training editor shows uncertain detections.** Detections below the camera's confidence appear as dotted outlines with their score, the plus labels one. Leave the ones that show nothing.

- **Training collects the frames a model learns most from.** Out of each moment it now picks objects the detector was unsure about, small ones and animals before large, obvious ones.

- **The Faces view marks pictures that hurt recognition.** A person's training pictures show a mark when the face is unclear or only partly visible, when the same picture is there twice, or when it is also filed under someone else. Assigning an unknown face warns about the same, and unclear faces no longer collect under Unknown Faces. Needs the NVR plugin and AI backend update.

- **The event trace shows what your settings dropped and how each face was read.** Faces and plates below your settings appear dashed with the setting they missed, and a track shows how sure the detector was in that frame. Each face read shows whom it matched or came closest to, and how many reads agree on the name.

- **Event pictures show who walks along.** Two people walking together or a person with a stroller now share the event picture, instead of a tight crop around one of them. People standing still stay out of it.

### Fixed

- **Fewer wrong names on faces.** One picture that looked like someone else was enough to name a person for as long as the camera followed them, so automations and AI descriptions reported the wrong person. A person now gets a name once three pictures of the face agree, a picture that looks about as much like two people counts for neither, and a clear look late in a long visit still counts.

- **Someone sitting or standing still keeps their face.** Their face went to no one and showed as unknown on the recording card, even when the person had been recognized before sitting down.

- **PTZ autotracking stays on the person.** The camera no longer aims two to four times too far ahead or turns to someone else after one missed detection. It holds for up to three seconds while the person is hidden, and they keep their track while the camera turns. The default lead is now 1.5 s.

- **Someone walking out close to the camera no longer hands their identity to the next person.** A person passing right in front of the camera and fading just before the edge was held as standing still for a minute, and whoever entered there next took over their track, with their face and name.

- **Walking straight toward or away from the camera counts as moving.** Someone who walked at the camera and past it was taken for part of the scene, and when they came back and walked into the room they showed as standing still, so their return caused no movement.

- **Someone taken for part of the scene is followed again once they walk off.** A person who went somewhere, came back to where they started and then stayed out of sight for a few seconds, bending over the car for example, was held as standing still, and their next walk showed no movement.

- **No extra person from cut-off legs or a head.** Where detection looks at a moving area up close, the part of a person reaching into it could count as a second person entering. It now belongs to the person.

- **Workers stay connected.** After a while the main server stopped taking worker connections, and every worker dropped again a second after connecting until camera.ui was restarted on the main server.

- **A login proxy in front of camera.ui gets to ask for its login again.** Once the session of Pangolin, Authelia or a similar proxy ran out, the browser opened camera.ui from its cache and the page stayed on "Cannot reach your home server". Page loads now go through the proxy, also when the session ends while camera.ui is open. Without a connection the cached page still opens.

- **People no longer take over each other's place in an event.** After a person was out of sight for a moment, someone near their last spot could continue as that person, and the one who walked away was never recorded as gone.

- **A confidence below 0.5 now works.** A person, vehicle or animal the detector was less than 50 % sure about never started an event, whatever the camera's confidence setting said. Values from 0.3 up now apply as set.

- **Face and plate confidence apply as set.** A face below the face confidence could still get a name and switch on the face sensor, and faces and plates were checked against the lowest object confidence instead of their own.

## [2.2.8]

### Added

- **Shortcuts, timeline and PiP in fullscreen.** In fullscreen the dots in the control bar switch the shortcuts, the timeline and the PiP source. This works in the camera view and for a single Camview tile, whose timeline shows only that camera. On a phone held upright, the timeline sits at the bottom of the screen.

- **The PiP source can be another camera.** **PiP Source** in a camera's sources now also lists the streams of your other cameras, grouped by camera. That fits a second lens, such as the tele lens of a dual-lens camera. Clicking the small picture opens that camera with its timeline and recordings, at the same moment during playback, and the camera you came from becomes the small picture.

- **Cameras can be hidden on Home.** With **Edit layout**, an eye on each card hides the camera from Home or shows it again. The choice belongs to your account, and the camera keeps streaming, detecting and recording.

### Fixed

- **Every face in a recording has its own picture.** With several people in one moment, a name could come without a picture, so that face could not be corrected, or a picture showed a different person than the name under it. Each face now keeps its own picture, also when two people got the same name, and a correction changes only the face you picked and trains recognition with exactly that picture. Needs the NVR plugin update.

- **Reinstalling a detection plugin no longer stops detection.** Cameras kept asking the plugin from before the reinstall, so only motion came through and the plugin's settings on the camera loaded without end. Cameras now follow the reinstalled plugin, and it keeps its sensors. Setups already hit by this recover with the update.

- **A plugin that does not answer can be switched off on the camera.** Its chip stayed greyed out for as long as its settings kept trying to load.

- **The assistant's cost estimates use current prices.** Claude Sonnet 5, Claude Opus 4.5 and several Gemini models showed a wrong price, and newer models such as GPT-6, GPT-5.6, GPT-5.5 or Claude Opus 5.5 were counted at the price of an older one. They now have their own prices, and a model not listed yet shows no estimate instead of a wrong one.

- **OpenRouter answers get through a rate limit.** A busy model, free ones in particular, made the answer fail right away. The assistant now tries again for up to half a minute.

- **A conversation that fails to load says so.** It used to open empty, as if it had no messages.

- **Plugins on a worker use the worker's own addresses.** They got the server addresses of the main server, which do not exist on the worker, so HomeKit on a worker always fell back to all interfaces. **Edit Worker** in the workers list now picks the addresses for each worker.

- **Home Assistant's internal network is no longer offered as a server address.** Settings > Remote > Network listed 172.30.32.1, which phones and Apple devices cannot reach. Without a selected address, the apps and local discovery also got it. An address you picked earlier stays in the list until you remove it.

- **The player keeps its controls with the timeline open.** On tablets the timeline lay over the video and the control bar disappeared. The control bar now sits below the timeline.

- **The PiP source no longer covers the timeline.** It moves up when the timeline opens. After swapping the two pictures, the timeline stays on the large one instead of moving into the small one.

- **The camera.ui panel in Home Assistant keeps your menu layout.** It showed the default menu and ignored the order you set in camera.ui.

## [2.2.7]

### Changed

- **The Apple TV app opens your server right away.** With a single server it skips the server picker. With several, **Open at launch** in the app's settings makes one of them the start server; **Switch server** still leads back to the picker.

### Fixed

- **Live views on the Apple TV play smoothly.** With many cameras on screen, Camview in particular, the picture hitched every second or two, and now and then a live view jumped back a second and played it again. Muted tiles no longer process audio at all, which also takes load off the Apple TV.

- **The month arrows of the timeline's date picker work on phones.** The picker opened under the status bar, now it opens in the middle of the screen.

- **Opening a camera animates without a jump on iPhone.** When Home was scrolled, the card jumped to the top for a moment before it moved, and on the way back Home flashed at the top.

- **Home shows the last snapshots right away.** Coming back from a camera, the cards showed a spinner for a moment although the snapshot was already there.

- **The assistant stays in place when the keyboard opens on phones.** A new chat no longer slides up and jumps back, and the button to jump to the latest message no longer shows up while you are already at the bottom.

- **Panels and dialogs hold still while you type on iPhone.** Over a scrolled page, the camera panel, the assistant panel and dialogs jumped when the keyboard opened or closed. Dropdowns in dialogs no longer jump when they open, stay open when you tap their search field, and move above the keyboard.

- **Correcting a person on a recording card hits the right face.** With two people in one moment, the main picture carried only one name, and correcting it there renamed the other person and filed their face under the new name. The main picture now names everyone, like Azra +1, and after a correction the card stays on the face you corrected.

- **Ungroup in Recordings keeps the episodes.** Turning it on hid every episode card, so cards seemed to go missing. With a semantic search it also sorted the results by time instead of by match.

- **Server updates finish on slower machines.** An install that took longer than five minutes was reported as failed, and the new version only arrived with a manual restart. **Settings > System** also offers the restart again when an update is waiting for it.

## [2.2.6]

### Added

- **Rooms can be deleted from a camera's settings.** Next to the room there is now a delete button.

- **Zooming grows the player in the event and episode dialog.** On phones the picture gets taller while you zoom in, like in the camera view.

- **Scheduled prompts can have their own model.** Pick it when you create one or change it later in the menu of the scheduled prompt.

### Fixed

- **Changing a camera's room in its settings works.** The camera stayed in its old room, only the new room was created. A camera placed on the floor plan leaves the plan when it moves to another room, so drag it into its new room there.

- **Opening a camera and going back animates every time.** The card now also flies back into Home or Camview when that page still had to load, or when camera.ui was opened right on the camera.

- **Recordings counts episodes too.** In the Episodes tab the sidebar now shows how many episodes you see, like it does for events.

- **A new scheduled prompt keeps its profile.** The profile picked when creating it was not saved, so it ran with the default model.

- **The assistant chat works better on phones and tablets.** Conversation settings and memory open right above the text field, the same on every device, and choosing tools, model or profile no longer closes the keyboard. The keyboard also stays open when you jump to the latest message, and saving settings as a profile asks for the name in its own dialog. The keyboard no longer pops up by itself when the chat opens.

- **An updated plugin starts without a restart of camera.ui.** After updating a detection plugin, camera.ui kept the plugin's old description and refused what the new version brings. The plugin stopped right after loading its models, and reinstalling did not help.

## [2.2.5]

**New plugin: Apple LLM.** Brings Apple's on-device model into camera.ui as an assistant model. It answers on the Mac the plugin runs on and it can use the assistant's tools. Needs macOS 26 or newer on Apple Silicon with Apple Intelligence turned on, pictures need macOS 27. Which model answers depends on the Mac, and all of them hold only a short conversation: good for questions about your cameras and the documentation, weaker on long tasks with many steps.

**Face recognition needs two steps after this update.** Update the detection plugins along with camera.ui, then pick the face recognition plugin for each camera under Plugins. Recognition stays off until both are done. The plugins fetch a new model on the first start.

### Added

- **The training editor can reuse the boxes of the previous image.** A button in the editor (or `V`) shows them as dashed outlines, a tap on the plus takes one over, `Shift` + `V` takes all. Boxes that are already covered are left out.

- **A model can be told how much context it holds.** Its dialog has a context window field, empty for the general budget. camera.ui then fits the request to it: the procedures and the feature list leave the prompt, tools the question did not start from are listed by name and fetched when the model asks for them. That makes a small local model usable, and it keeps a large installation with many plugins from filling the window with tool descriptions.

- **The assistant can use a model a plugin brings along.** Such a model shows up in the model dialog next to OpenAI, Ollama and the rest, with no key and no address to fill in. That covers models without a web interface and models that run on another machine in your house.

- **The assistant can tell you which sensors are on.** It lists the lights, switches, locks, doors and alarm systems you set up with their current state, and which cameras detect something right now.

- **A conversation keeps its model.** Each conversation remembers which model answered it, and opening it again picks that model in the chat instead of the default.

- **Small models can get their tools picked for them.** With "Pick the tools first" in the model dialog camera.ui asks the model first which tools a question needs and offers only those. That helps models that lose track in a long tool list, at the price of one extra call per question.

- **Try face recognition from the plugin page.** A detection plugin has a new tab next to face detection: drop a picture and see who camera.ui takes it for and how sure it is, with the points the face was lined up on.

- **The Faces view says when a person has too few pictures.** Below 10 pictures a person is often missed, their dialog now says so.

### Changed

- **Recordings shows the total.** The sidebar reads "40 of 312 recordings" while more are still loading, counted in the cards you see, grouped or not. On the Apple TV the Today tile shows the real number of events on a busy day instead of stopping at 500. Comes with the NVR plugin update.

- **The assistant asks less of the model per question.** Every tool describes itself in a sentence or two, and a documentation question comes back with the whole matching section instead of a short excerpt. A question costs about a quarter fewer tokens, and small models pick the right tool more often.

- **Face recognition got its own step, and it recognizes far more.** A face is lined up on eyes, nose and mouth first, and one seen from the side or steeply from above gets no name instead of a wrong one. Boxes show up without waiting for it, and recognition can run on another machine than detection. Enrolled pictures are embedded again by themselves, pictures without a clear face are removed along the way.

- **Face recognition is set by a step, not a number.** The camera setting used to ask for a similarity between 0.3 and 0.95, a number that only ever made sense for one recognition model. It is now Strict, Balanced or Relaxed, and camera.ui fills in what that means for the model in use. Every camera starts on Balanced, which is what the old default did.

- **Named people stay on one line.** With more than a handful of faces the list of named people pushed everything below it off the screen. It now sits in a single row you scroll sideways, with arrows on both ends.

- **Training: a submit button of its own and a filter for the list.** Verified frames could only be sent through the selection menu, which hardly anyone found. A submit button now sits below the selection button and sends everything verified, greyed out with a hint while nothing is verified yet, and a line above the list says what to do first. Next to the search field a filter picks all, new or verified, each with its count, and the list scrolls on its own while search and filter stay in place.

- **Recordings rearrange smoothly.** Resizing the window or opening the filter sidebar made the page crawl, on fast machines too: the cards were rebuilt from scratch while the grid followed the new width. They now follow along without stutter, and scrolling through a long list got lighter as well.

- **The camera settings show the codecs by their usual names.** A source lists what the camera itself sends, for example "H.264 · High · 5.1" or "AAC · 16 kHz", instead of internal names mixed with the audio formats camera.ui converts to.

- **Remote access no longer downloads its tunnel program on first use.** camera.ui brings it along and keeps it on a tested version, so the first connection starts right away. Windows on ARM gets remote access at all now.

- **Two-factor sign-in is stricter.** Right after setting up two-factor authentication, a second device needs the next code from the app.

- **An update installs exactly the versions that were tested.** An update used to fetch the newest available version of every part camera.ui is built on, so an install could end up with something nobody had tried, in bad cases breaking the start. The server and the launcher now bring a fixed list with them.

### Fixed

- **The filter sidebar in Recordings stays open while you click through the recordings.** On medium-wide windows it closed with every click on a card.

- **Two people close together are no longer counted as one.** Two children one behind the other or two people on a sofa could become a single person, with one name and one track for both.

- **Episode cards show their picture as early as the events do.** They used to wait for every event thumbnail of the page and appeared a step later.

- **The recordings list scrolls freely on the phone.** It used to catch on every row, which made a long swipe stutter.

- **A face standing next to a recognized person no longer borrows that person's name.** Two people close together could end up with the same name on the recording card and in the face pictures.

- **The detection trace no longer leaves the first pictures empty.** Opened in the middle of an event, the first seconds of the strip stayed blank and their pictures turned up ten seconds too early.

- **A second camera.ui on the same folder refuses to start.** Two instances on one home emptied each other's temp folder, fought over the same worker identity and, on the way out, killed each other's processes. The second one now stops with a message naming the folder, and the launcher no longer treats the running instance as a leftover to kill.

- **A worker that crashes and comes back keeps its plugins.** When a worker restarted within a few seconds the main instance never noticed, and a plugin that had dropped out in between stayed stopped until the plugin was restarted by hand. The main instance now sees the new process and hands the plugins back.

- **Recaps of a day or a week come as a card again.** Most models answered with a text list and only the largest built the card with the moments. When a model still answers with text, camera.ui builds the card from the day's moments itself. A request for pictures now also brings the pictures of those moments.

- **The assistant no longer stays silent after looking something up.** Some models fetched the data and then ended without a word until you asked again.

- **A small model no longer fills its memory with your questions.** A model with a short window stored what you asked as facts about you, and those lines took room in every answer and steered them. Such a model now remembers only what you tell it to remember.

- **Some cameras showed no picture on one of their streams for minutes after a start.** They accept a request for two-way audio they cannot serve and then send no video on that connection. camera.ui now notices and connects without it. "Disable two-way audio" on a source also stops the request itself, before it only hid the microphone button.

- **Deleting a box with the keyboard closes its label menu.** The menu stayed open in the training editor after `Del`.

- **The assistant lost the thread in long answers with pictures.** A few snapshots were enough to make it forget most of the conversation, and with a small model it could forget the question itself and answer with a greeting. Both are fixed, and a small model no longer stops after looking at pictures.

- **The timeline card of a doorbell or lock event is no longer empty.** When such an event also had a person or another detection, its card showed a grey box and could hide the picture of the detection next to it. The card now shows the scene of the event.

- **Snoozing a camera during an event no longer kills its detections.** A camera with its own motion sensor (ONVIF and similar) stayed silent after the snooze ended, until a full restart. Stopping or restarting the detection process mid-event had the same effect.

- **`cameraui logs` keeps showing new lines.** The log view went silent once the log file was trimmed, which happens every few hours, and only came back after the file had grown past its old size again.

- **Contact sensors showed the wrong state.** A closed door was listed as open and an open one as closed. Automations were not affected, they always used the real state.

- **Detection settings no longer show the wrong plugin.** Switching between object, face and the other detection types in a camera's settings could bring up the settings of the camera's own plugin instead of the selected detector, and the next save then went to the wrong place.

- **A desktop app used as a worker follows the beta channel.** It kept looking for stable releases while the rest of the installation ran a beta, found no app update, and the updates page then had nothing to offer for it. It now takes the channel from the main instance and checks again right away.

- **A failed camera change no longer stops the server.** If one part of a camera change went wrong, applying the privacy zones for example, camera.ui shut itself down. The failure is written to the log now and the rest of the change is applied.

- **Detections come back after unsnoozing a camera.** If the detection process did not come up again, the camera stayed silent until camera.ui was restarted, and the log said nothing about it. A process that does not report itself ready is now given up on, written to the log and started again.

- **Signing in with a backup code works again.** The code came back as a server error instead of letting you in. The same happened when using one to switch two-factor authentication off or to generate fresh codes.

- **An outage no longer washes out the whole timeline.** Where recordings or detections sit next to it, the marking of a camera that was down keeps to its own column instead of covering them. On an empty stretch it stays as visible as before, and its label now follows you through the whole outage while scrolling.

- **Filtering recordings stays instant, however much you have recorded.** Picking a filter such as a door lock or a face made the page search through the whole history of every camera, which took seconds on a long history and sometimes ended without a result. The filter now goes straight to its entries. Comes with the NVR plugin update.

- **A filter no longer reports "no recordings" when the search only took too long.** On a large history the filtered search could run past its time limit, and the page then claimed there was nothing recorded. It now tries once more by itself and says plainly when it failed, with a button to try again.

- **The recordings page no longer opens into an empty screen.** It took several seconds on the first visit, with nothing to look at in the meantime. It now shows placeholders right away and the recordings arrive much faster. Comes with the NVR plugin update.

- **The assistant no longer ends a long question with an empty answer.** When a question needed more tool rounds than allowed, the run stopped without a word. It now sums up what the tools returned and says what it could not check.

- **A model without tools says so instead of pretending.** Such a model was still told to work with tools, so small local models failed with an error or wrote tool calls into the answer. It now answers from the conversation and tells you that live data needs a model with tools.

- **A conversation with the assistant no longer dies for good.** After a run that was cut off, for example by closing the chat while it was still answering, every further question in that conversation came back as an error like "400 status code". The conversation repairs itself now, you no longer have to start a new one.

- **Conversations can be deleted from the small chat window.** The history there now has a delete button per conversation and one for all of them, like the assistant page.

- **The speaker button no longer stays greyed out while the camera sends sound.** After a server restart it could stay disabled on a random camera until the next restart, even though live view, recordings and talkback had audio. The button now follows what the camera actually offers, also when talkback runs over a second source, and a sleeping battery camera is not woken just to check.

- **Two-way audio works again on plugin cameras.** Since 2.1.13 the microphone button stayed greyed out on Reolink and other plugin cameras, and HomeKit dropped the talkback. The same happened to any RTSP or ONVIF camera with a connection timeout set in its source settings.

- **Live view recovers when the camera switches its codec.** After changing a camera from H.264 to H.265 or back in its own settings, open live views froze until you reloaded them. They now reconnect by themselves.

- **Tapo cameras set to H.265 show a picture.** Live view and recordings stayed black, because the stream was always set up for H.264.

- **The certificate covers your instance's IPv6 address.** Opening camera.ui over IPv6 warned about the certificate even with its root certificate installed, because only the IPv4 address was listed in it. Existing installs issue a matching certificate on the next start, the root certificate stays as it is.

- **Installing a plugin no longer freezes on a stuck login shell.** The install could wait forever without a message, and every further install with it. It now carries on after a few seconds.

- **Leftover processes are cleaned up on Windows too.** After a crash or a hard stop, old camera.ui processes kept running there and the start-up check passed them by. On Windows on ARM that check failed outright.

## [2.2.4]

### Added

- **Jump to a time in the event trace.** Type a clock time above the frame strip and the trace opens there, with earlier frames a scroll away. Opened from a card, the trace starts at the moment the card shows; from the camera view, at the moment on screen. A trace of an event that ran for hours used to start at the beginning and page from there. Needs the NVR plugin update for the jump.

### Changed

- **"Ask the assistant" on a camera knows what you are watching.** During playback it asks about the moment on screen instead of what the camera sees right now.

### Fixed

- **Motion events keep their trace.** An event with motion but no detected object stored its trace only when it ended, so a restart during the event lost all of it, and a running event showed "No trace stored". The trace is now saved while the event runs. Needs the NVR plugin update.

- **Tapping a label in the training editor opens its menu again.** Depending on the browser, the menu closed in the same instant it opened, so a box could only be relabeled or removed by tapping inside it. Seen in the Home Assistant panel and on some phones.

- **No more "Token expired" errors.** A request sent just as the login token ran out failed with that message, for example when saving in the training editor. It now waits for the renewed token and repeats itself.

- **The episode player's clock waits for the picture.** It started ticking as soon as an episode opened, while the video was still black, and again at every cut. It now starts with the first frame, as the event player does.

- **Camera pictures come back after waking the app.** After the iOS or Android app returned from the background, the Home cards could stay empty until you changed the page. Every picture fetch was silently pulling the rug from under the cards showing it, and the refresh after reconnecting skipped the cards that were still re-attaching.

- **The camera's own detection now backs up ours.** A person who is in view for only a moment, behind a fence or a clothesline, used to need two sightings from our detector before anything counted, and a single glimpse was dropped as a flicker. When the camera's own AI (Reolink, Dahua, ONVIF analytics) reports the same kind of object at the same moment, one glimpse is enough now, and the card shows the picture of that glimpse even when the report came in a moment later. The camera report never creates anything by itself. Comes with the native detection update.

- **A visitor at the usual spot is detected again.** Where everyone first appears, at a gate or a door, the tracker could take a new person for the quiet return of someone seen there minutes earlier and keep them out of the timeline, the recordings and the notifications until they moved well away from that spot. A person seen there more than five minutes after the last one is a new visitor now, and someone standing right next to such a spot no longer inherits the other one's identity. Parked cars keep their identity as before. Comes with the native detection update.

- **A recording card opens the video at the moment it shows.** Since 2.2.3 a card of a long event names its latest visitor, but tapping it still opened the video at the event's start, hours earlier.

- **Plugin settings of a camera load after a server restart.** With the camera drawer open across a restart, a plugin's camera settings could spin forever or show the settings of another plugin. The drawer now waits long enough for the plugin to come back, refetches after a reconnect, and clears the form when you switch plugins. The hub chips no longer fall back to the first plugin when you return to the tab.

- **A camera outage no longer hides the other cameras in the multiview timeline.** One offline camera painted the shared timeline in its color and covered the recordings and detections of every other camera for as long as it was down. The outage now shows as a marker with the camera's name, and the others stay visible. In the single-camera view, a camera that lost only one of its streams no longer looks as if it had stopped recording.

- **Outage labels stay readable while you scroll.** The label of an outage longer than the screen used to scroll away, leaving only the color. It now follows along until the band ends.

- **Metrics show real numbers for detection.** The high-resolution stream could show more than 100 fps, processing times grew with every motion check, decoding counted the catch-up after a pause as one frame, and cameras with their own AI counted each object twice. Each figure now divides by the work it measures. Without an object detector, Processing shows the scaling for motion.

- **Door locks and garage doors show a picture in the timeline.** A lock or garage door set as a camera trigger left an empty card in the timeline. It now shows the camera picture from that moment, like a doorbell or a contact sensor.

- **Alarm system pushes are sent again.** A security system set as a camera trigger sent no notification when it went off, and the Recordings filter for it found nothing.

- **Recordings no longer claim there is nothing to show.** Picking a filter while the list was still loading could leave it empty until you opened the page again.

## [2.2.3]

### Changed

- **Choose when a camera takes a new snapshot.** The Snapshot section of the camera settings has one choice now instead of a switch and two timers: regularly on a timer (up to an hour apart), when someone views the camera and the picture is older than an age you set, or only on request, for battery cameras that should stay asleep until an automation or the refresh button asks. Pictures taken by an automation or the refresh button show up on the cards and in Home Assistant right away, without reloading, and a changed privacy zone blacks out the stored picture at once.

- **Recordings show a long event by its latest visitor.** An event that keeps running for hours was missing from Recordings until it ended, and afterwards its card sat at the start time with the first picture, so a person seen later was buried hours down the list. The event now appears while it runs, its card shows the newest span, and the list orders by when something last happened. A named face or plate still fronts the card. Needs the NVR plugin update.

- **Scheduled prompts fit on phones.** The title gets its own line with the badges right below, and the switch became a pause button next to run and delete, which move into a menu on phones. Paused prompts are dimmed, and the error of a failed run shows on its own line.

- **External MCP servers fold up.** Each server shows its name and connection state and opens with a tap, which keeps the card short with several servers. The on switch and the remove button moved inside.

- **Updates and Settings moved under System in the phone menu.** They sat under Actions next to reload and log out.

- **Shorter page lists under tables.** The pager shows three page numbers instead of five. First, previous, next and last stay.

### Fixed

- **The training editor no longer shows a broken picture.** When newer pictures arrived while the editor was open, camera.ui made room by removing older unreviewed ones, and the editor kept showing the removed entry without its picture. Such entries now drop out of the editor, and if it is the open one, the editor moves on to the next.

- **Logs find a plugin or camera right after a restart.** With a plugin's or a camera's log open during a restart, the view claimed the plugin does not exist, because the request came in before the plugins were loaded. It now waits for the start to finish.

- **Recent Events show their placeholders right away.** Since the filter arrived, the row stayed empty for a moment when the page opened and the cards then popped in all at once.

- **Recent Events show the right picture for activity in a long event.** When an event ran on for hours (a cobweb or laundry in the wind keeps the motion going), a person spotted later in it got the picture from the event's start, hours old and in daylight at night, once the app had been in the background in between.

- **Privacy zones black out snapshots again.** Since 2.1.12 the masking of camera snapshots failed every time, so with the default setting the snapshots went out unmasked, and with "drop" they were not sent at all. The Image Input step of automations also failed when it resized a picture from an earlier step.

- **The assistant chat stays at the latest message when the keyboard opens.** The composer moved up but the conversation did not follow, so you had to scroll down again. The faded band above the composer is gone too.

- **Dictation in the iOS and Android apps.** Tapping the microphone in the assistant did nothing. Needs the app update. When dictation is not allowed or fails, the composer now says so instead of staying silent.

- **A finished assistant action is not asked for again.** A phone that woke up with an old copy of a conversation could send it once more. The assistant then asked again for a change that was already done, and the conversation lost its newer part. camera.ui now refuses the outdated copy and the conversation reloads.

- **Training badges stay readable on pictures.** Uploading, upload failed and verified were see-through in dark mode.

- **Training editor.** The selected box lies above all others and sinks below them once you select something else. Space on the last picture verifies it and closes the editor.

- **Ollama models see their tools.** Ollama answers with a 4k token window unless asked for more, and the assistant's instructions did not fit. The model then claimed it could not check the cameras, and a picture ended in "exceeds the available context size". camera.ui now requests a window that matches the context budget.

- **Leaner requests to the model.** Rarely used tools (REST calls, documentation pages, forgetting facts, setting hints) load on demand instead of going along with every question. With the NVR plugin update that also covers its face, plate, favorite, clip and text alert tools. Every model call carries about a quarter fewer tokens, which local models feel most.

- **Gemini no longer gets stuck loading a tool.** The Flash models sometimes garble the name of the tool loader, the call failed and was repeated until the turn limit, and the answer came back empty. Such names are repaired before the call runs.

## [2.2.2]

### Added

- **Choose what shows in Recent Events.** A filter button on the home screen hides chosen detection types per camera, for example cars on a camera facing the street. Hidden events are still detected, recorded and found in Recordings, and an event where someone walks by while a car passes still shows. The choice belongs to your account and follows you to every device. Needs the NVR plugin update.

### Fixed

- **Long activity stays visible on the timeline.** Activity that goes on for hours is one event, and it disappeared from the timeline as soon as you looked at a stretch that did not contain its beginning. Needs the NVR plugin update.

- **Detections come back after a restart during ongoing motion.** Restarting while something was still moving in front of a camera left the timeline empty for that camera until the motion stopped, with recordings running normally the whole time. Needs the NVR plugin update.

- **Pictures from the assistant show up in the notification center.** A push the assistant, a scheduled prompt or an automation sent with a picture arrived with the picture on the phone, but without it in camera.ui's own notification list.

- **The assistant sends the picture of the moment you talked about.** Asked to push the picture of an event it had just found, it took a new snapshot of the camera instead. It now attaches the picture of that event.

- **Clip pushes from the assistant play on the phone.** The push carried the clip under a path only the camera.ui app itself could resolve, so the iPhone showed no video, and the clip started at the beginning of the event, before the person was even in the picture. It now sends a short clip around the moment the picture shows, with a link the phone can load. Needs the NVR plugin update.

- **The download button for a clip always shows.** After an answer with several recordings, the download button of an exported clip could be missing under it.

- **Weekly recaps with pictures work with Anthropic and OpenAI models.** When several tools returned pictures at once, the request put the pictures between the results and the provider refused it with an error about tool_use ids without tool_result. The pictures now follow all results.

- **The assistant answers in Italian, French and other languages.** The answer language offered only German and English, so the event descriptions of the NVR plugin could not be set to another language anymore. It now lists the common languages. Needs the NVR plugin update for the descriptions.

## [2.2.1]

### Added

- **A jump button in the chat.** Scrolled up in a long conversation, a small arrow appears above the text box and takes you back to the latest message.

### Fixed

- **The assistant answers the next question again.** After an answer that had used tools, the following question could come back empty or simply repeat the previous answer, mostly in longer conversations. The conversation is now passed to the model in the same shape the model itself produced.

- **A question from the assistant scrolls into view.** When it asked something back, the question could sit below the visible area, in the small window especially, and it looked as if nothing had happened. The conversation now jumps to it.

- **Opening a page from the chat finishes the request.** When the assistant opened a camera, a page or the settings for you, the page change could cut its own request short, leaving the step spinning in the conversation forever. The step is now reported as done before the page changes, and a step whose answer never arrived shows as not finished instead of spinning forever.

- **No dimmed screen left behind after a reload.** With the assistant open as a side panel, reloading the page could leave part of the dimming on screen while the panel itself was closed. The side panel now starts closed, the small window bottom right still comes back on desktop.

- **A stuck step no longer blocks the conversation.** If the assistant opened a page for you and its step never finished, a server restart in between for example, that conversation swallowed every new message. The step is closed when the conversation is opened again, the browser's own leftover of it is ignored, and you can write in that conversation as usual.

## [2.2.0]

**camera.ui gets an assistant.** A chat that knows your instance and the documentation, answers in plain language, runs the tools you allow, and lives on every page. Bring your own model: a local Ollama or any OpenAI-compatible server keeps everything at home, or use an OpenAI, Anthropic, Gemini or OpenRouter key. Everything that touches recordings, episodes, faces and alerts comes with the NVR plugin update.

### Added

- **Talk to your cameras.** The Assistant view answers questions about your instance: what happened today, whether every camera is online, what a camera sees right now. The sparkle button in the top bar opens it on every page, as a side panel or as a small window bottom right that keeps the page usable while you chat. Setup lives under Settings, Assistant.

- **Your rights, your confirmation.** The assistant can do what your account can do in the app and nothing more. Anything that changes something is shown to you first and runs after you confirm, with the values open to correction, and passwords, tokens and camera credentials are masked before they reach the chat.

- **Models, tool groups and profiles.** Add local and cloud models side by side under Settings, Assistant, and decide which ones users may use. In a conversation you pick the model, turn tool groups (camera.ui, documentation, each plugin) off and add instructions. Save such a setup as a profile ("night watch": recordings only, short answers) and apply it with one click.

- **It knows camera.ui.** The assistant carries the user documentation and looks up how a feature works before it answers, so "how do I set up two-factor login" gets a real answer with the right page. It reaches what the API never exposed: cameras and sensors found in the network and their adoption, the notification history, logs, update checks, MQTT and process states. When something is out of its reach it says so and names the place in the app.

- **Recordings, episodes and faces in the chat.** The assistant searches recordings, episodes and faces, fetches event pictures and builds a recap of a day or a week with the moments that matter. Ask for the clip of a moment and it lands as a download button in the chat, or as a video notification on your phone. The faces the recognition could not name come up as pictures, so you name, ignore or correct them in the conversation. It also lists the license plates of a period, tells when a camera is busiest and where in the picture the activity was, and shows the stretches a camera did not record.

- **The detection plugins at work.** Ask what the object detection sees on a camera right now, read the plate on an event, or check how well a picture matches a description. Attach your own picture, audio recording or video clip with the paper clip (or paste a picture) and ask the same about that file.

- **Automations in plain words.** Tell the assistant "when someone is on the terrace at night, send me a push with a picture" and it builds the automation, shows you the flow and creates it after you confirm. The result opens in the editor like any other automation.

- **Alerts in plain words.** Tell the assistant "let me know when someone carries a parcel to the door" and get a push with the picture whenever an event looks like that. The assistant shows past events that would have fired, so you see whether the words fit, and with Moments AI configured the model checks every hit on the pictures before the push goes out. An alert can also run for a while only: "keep an eye on the driveway for two hours" reports every hit into that conversation and closes with a summary.

- **Scheduled prompts.** Ask for a summary of the day every evening, or a camera check every morning, and the answer arrives as a push or a saved conversation on schedule. A weekly recap is one click away: schedule "Every Sunday" and ask for the highlights of the week with pictures. Manage the schedules under Settings, Assistant, or ask in the chat.

- **Automations can ask the assistant.** The "Ask the assistant" action takes a question and the picture of the flow, and answers as a push or a conversation, or stays silent when there is nothing worth telling.

- **Search recordings in your own words.** With the assistant set up, the filter sidebar on the recordings page takes a sentence like "cars in the driveway yesterday" or "favorites with the doorbell" and sets the filters for you, including an AI search when the words describe a scene. A note tells you what the filters cannot express.

- **The assistant navigates the app.** Ask it to "show me the garden camera", "open the recording from 7:12" or "go to the automations" and the app goes there for you. On the camera page it can jump the timeline ("go back an hour") and zoom it.

- **Cards and forms instead of walls of text.** A day recap or a system check comes as a card whose rows open the moment, and an ambiguous question ("which camera?", "which time range?") gets a small form to answer instead of a text round trip. Pictures and the buttons that open a recording or an episode sit under the answer, the tool steps fold into one block.

- **Working with a conversation.** Every message has actions: edit your question and resend it, regenerate an answer, delete an exchange, or branch the conversation from any point into a new one. A stopped answer offers to continue where it broke off, and the next message can be typed while an answer still runs. A dropped connection, a reload or a second tab picks up a running answer, and a pending confirmation survives a server restart. A microphone next to the text box turns speech into text, in browsers that support it.

- **The assistant remembers you.** Facts from earlier conversations (your dog's name, which camera watches what) carry over, and the list is shown to you so you can make it forget any of them.

- **Thinking, costs and budgets.** A **Thinking** setting picks how long the model reasons before it answers, every answer ends with a small line showing tokens, duration, speed and an estimated cost for cloud models, and Settings, Assistant shows what each user and plugin spent per model and month. Small local models get a context budget setting, and two limits say how many conversations per user and pictures per conversation the history keeps.

- **Shell commands, if you allow them.** An admin can let the assistant run host diagnostics: disk usage, whether a camera answers on the network, processes, container logs. It is off by default, every command is shown to you before it runs and waits for your click, and it is never offered outside the chat.

- **Home Assistant and other MCP servers.** Under Settings, Assistant you can add external MCP servers. With the Home Assistant MCP server integration and a long-lived token the assistant switches lights, scenes and climate ("turn on the hall light when someone is at the door" becomes an automation with a Home Assistant action, "is the garage door closed" a direct answer), and it asks before it runs a tool there. In the tool list you decide which of these tools may run without asking, the ones that only read for example.

- **camera.ui as MCP server.** Claude Code, Claude Desktop, Cursor and other MCP clients can talk to your instance directly with their own model: cameras, snapshots, recordings, system status and the whole read side of the API. Tools that change something stay off until you allow them. Enable it under Settings, Assistant, with an API token from your account.

- **Automations react to plugin notifications.** The System event trigger has the option "Plugin sends a notification": every push a plugin sends can start a flow, with the title and the notification data as variables. A text alert of the NVR plugin can switch a light that way.

### Changed

- **Event descriptions use your assistant models.** The NVR plugin keeps no provider or key anymore: allow it under Settings, Assistant, Plugin access and pick one of your models. If you had a provider configured in the plugin, add it once under Settings, Assistant, the old fields are not migrated.

- **Training only collects a frame when the scene actually changed.** Busy cameras used to fill the queue with near-identical pictures: the same parked cars came back event after event, sometimes with half of them unboxed, and verifying meant redrawing the same boxes again and again. Now a frame is only taken when something new is in the picture, a new object, a changed position, a fresh face or license plate, and what has already been submitted stays remembered across events. Collected frames also come pre-labeled more completely: objects outside your detection zones or with labels you never selected are drawn in too, they are visible in the picture and belong in the labels.

### Fixed

- **The floor plan editor works over plain http again.** Opened through the Home Assistant ingress or any http address, adding a room or a level failed with an error about a missing browser function.

- **The keyboard behaves in the apps.** A tap outside an input puts the keyboard away, taps into dropdown panels keep it open. Views, dialogs, drawers and bottom sheets shrink or lift with it so the focused field stays in view, and the terminal key toolbar moves up with it instead of hiding behind it.

- **Trace bundles and automation exports save in the apps too.** The trace download buttons and the automation blueprint export did nothing in the mobile app; they now hand the file to the share sheet like every other download.

- **Unsnoozing an offline camera no longer loses its detections.** If the camera happened to be disconnected in the moment of unsnooze (or enable), detections stayed off for good until a server restart, with nothing in the log. The detection process now remembers the intent and starts with the camera's next connect.

- **The recording bar grows smoothly again.** At the live edge it advanced in 5-second jumps since the timeline performance round; it now follows the clock every second like the rest of the timeline.

- **Picture-in-picture keeps playing.** Putting a camera view into PiP and switching away from the tab used to end the stream after 30 seconds, closing the PiP window (seen on Safari). The PiP stream now stays live; the usual battery-saving pause still applies to everything else and kicks in once the PiP window is closed.

- **Switching a camera between H.264 and H.265 no longer breaks old recordings.** Playback and export follow the codec the footage was recorded with, not the one the camera streams right now. Needs the NVR plugin update.

- **Fixed a decoder restart loop.** A camera stream whose decoder was still warming up could tear it down and rebuild it on every frame, flooding the log and delaying snapshots and detections.

- **A detection no longer dies when the stream housekeeping races it.** Right as an event switched the analysis to the main stream, an idle cleanup could pull the image scaler out from under the running detection ("Scaler has been disposed" in the log), losing the detections of that moment. The scaler now recovers on the spot.

- **Face corrections stick now.** Correcting a face on a still-running event no longer reverts moments later, a face upgraded from unknown to a name mid-event no longer leaves a stale unknown tile on the card, and the small pictures on a recording card keep their order. Needs the NVR plugin update.

- **The Faces page updates in place.** Deleting or ignoring faces no longer reloads the whole gallery, and the face groups keep their order instead of jumping around.

- **No more controls without effect for users.** Users without admin rights saw the favorite star and "Correct person" on recordings and could move a room to another level on the floor plan, but none of it was saved. These controls and the "Favorites only" filter now show for admins only.

## [2.1.17]

### Added

- **Correct a face right on the recording.** If a detection names the wrong person, pick the crop on the recording card and assign the right name (or mark it unknown). The correction updates the event and trains recognition for next time. Needs the NVR plugin update.

### Changed

- **Slow connections stay usable.** Opening Recordings used to request everything at once; on weak Wi-Fi the connection could choke until requests timed out and pictures stayed empty. Pictures now load a few at a time and retry after a hiccup, and after a reconnect the camera snapshots refresh one after another instead of all at once. Needs the NVR plugin update.

- **The Faces page loads light.** Gallery pictures arrive progressively instead of as one huge chunk, and uploaded training photos are stored at a sensible size, with oversized ones from earlier shrunk once in the background. Needs the NVR plugin update.

- **Loading more recordings is visible.** Reaching the end of the list shows a small spinner while the next page arrives.

- **Cleaner event cards.** The star stays, everything else on a recording card (trace, download, correcting a face) moved into one menu. The sparkle badges on event, episode and timeline cards are gone: whether an AI summary exists shows where you read it, in the event dialog and the camera card's summary toggle.

- **Dialog header buttons no longer pop in and out.** The trace, download and export buttons in the event and episode dialogs are always visible now and simply stay disabled until they can act.

- **Training collects frames through the whole event.** Long events used to yield pictures only from their first seconds, and a false detection that sat still never showed up at all. Now the first picture of an event arrives within seconds and frames keep coming for as long as something new is in the picture, false alarms included, with frames showing faces or license plates preferred. Face and plate boxes also no longer appear in the wrong spot on a collected frame.

### Fixed

- **Zooming in the training editor works properly on the phone.** Pinch zoom no longer stutters or shows the picture doubled, and zooming no longer draws an accidental box.

- **The training page shows uploads as they happen.** Every frame visibly moves from queued to uploading, and after a reconnect or returning to the app the page catches up on its own instead of hanging on an old status. The page also scrolls as a whole now, and the contributions list opens fast however many you have submitted, loading more as you scroll.

- **The Reindex search button behaves on scroll.** It vanished on the first bit of scrolling and only returned at the very top. Now it hides and comes back with the scroll direction, like the floating buttons bottom right, and those return only after a deliberate upward scroll.

- **Leftover sensors of deleted cameras are cleaned up.** Deleting a camera could leave its plugin sensors behind as disconnected rows on the Sensors page. The server now removes them at start.

- **Sensors only show where their plugin is actually enabled.** A plugin activated for a camera brings along everything it can do, so a detection you never turned on (license plate, for example) still appeared on the camera overview. Now a sensor only shows once its plugin is enabled for that category. The Sensors page lists camera sensors trimmed the same way through the new "Show only enabled camera sensors" setting; "Hide camera sensors" still hides them all, and turning both off shows everything for cleanup.

## [2.1.16]

### Added

- **Help train camera.ui's own detection models.** The new Training page collects sample frames from your cameras on your own disk, capped per camera and cleaned up after two weeks. Nothing is uploaded by itself: you annotate frames (person, vehicle, animal, package, face, license plate with plate text) and submit only the ones you choose to the community pool with your cameraui.com account. Your submissions stay visible and removable, and the local collection can be turned off in the settings (trainings page).

- **Favorite events and episodes.** A star on the recording cards keeps a moment forever: automatic cleanup deletes around it and the footage stays playable, however old. The view settings in Recordings can show only favorites. Needs the NVR plugin update.

- **Home Assistant can back up camera.ui before a server update.** The update dialog in Home Assistant offers "Create backup before updating", and the integration settings can block installing updates from Home Assistant altogether. Needs the Home Assistant integration 0.4.1.

- **camera.ui in Home Assistant no longer carries its own bar above the app.** The Home Assistant menu button now sits where camera.ui's own navigation lives: top left on phones, and as a "Home Assistant" entry at the bottom of the sidebar on desktop when the Home Assistant sidebar is hidden. It only shows when Home Assistant has no sidebar of its own on screen. The top and bottom bars now run under the status bar and home indicator in the Home Assistant app, in camera.ui's colors, with no doubled spacing and no stray band in the wrong theme color. Needs the Home Assistant integration 0.4.1. The Home Assistant add-on gets the same on phones: camera.ui takes over the top bar and the menu button, on desktop the Home Assistant sidebar stays as it is.

### Changed

- **Recordings and timelines got faster.** Event lists open quickly no matter how much history the NVR keeps, searching doesn't stall while cameras record, and the timeline stays smooth with several live events on screen. Needs the NVR plugin update.

## [2.1.15]

### Fixed

- **Plugin cameras that wake slowly connect again.** A camera that takes a few seconds to start its stream (common on WiFi doorbells under load) could fail to come up at all, showing as offline while its recording stalled, after a recent change shortened the connection handshake. Plugin sources now allow enough time for the camera to answer.

- **Rescanning faces no longer shows a timeout error while it works.** On a large backlog the scan runs longer than the request allowed, so it reported a timeout even though it finished and updated the matches. It now runs in the background and reports the result when done. Needs the NVR plugin update.

- **CUDA detection works again on the NVIDIA Docker image.** The ONNX plugin moved to CUDA 13 while the `:nvidia` image stayed on CUDA 12.6, so detection silently ran on the CPU and RTX 50xx cards could not work at all. The image now ships CUDA 13 (host driver 580 or newer); a new `:nvidia-cuda12` image keeps the old base for older drivers, paired with the ONNX Legacy plugin. The plugin log now names the matching image when CUDA fails to load. A new `:nvidia-tensorrt` image carries the TensorRT runtime for the plugin's tensorrt provider, measured at roughly 2.5x detection throughput for about twice the VRAM.

- **Unexpected sign-outs from cameraui.com are fixed.** If the server is ever signed out, camera.ui tells you so you can sign in again.

- **The update badge no longer needs a full reload.** When the page loaded while the connection was still settling, the red dot on the Updates entry and the live update state never arrived, even though the updates page and notifications knew better. The affected channel now catches up on its own, and a connection setup that failed once retries instead of staying dead.

- **The metrics show the real device after changing a detection plugin's device settings.** Switching the ONNX execution provider, the OpenVINO or Hailo device, CoreML compute units, NCNN Vulkan or the Coral device kept the model cards on the previous device until a restart. Needs the updated detection plugins.

## [2.1.14]

### Added

- **Camview shows what a camera sees.** Next to the red glow, small icons name the active detections on each tile (motion, person, vehicle, face and the rest). A new button in Camview's quick menu turns glow and icons off.

- **Mode switching without a tray icon.** The desktop app's mode switch now also sits in the app menu under File, and starting the app a second time with `--switch-mode` opens the mode picker in the running instance. For Linux desktops that show no tray icon.

- **The detection trace zooms.** Mouse wheel, pinch or a double tap zoom into the frames, with the same feel as the live view, so a distant animal is readable. Works in playback and on the episode trace pictures too.

- **The Apple TV app controls PTZ cameras.** A camera that can pan, tilt or zoom gets a move button in its live player: hold a direction to move, a short press nudges a little, with home and preset buttons when the camera offers them.

- **Apple TV camera tiles can show the whole picture.** The new "Whole picture" toggle in Camview fits each camera into its tile with bars instead of cropping, so a 4:3 camera no longer loses its edges next to widescreen ones. Remembered per view; cameras that match their tile shape look the same either way.

### Fixed

- **Controlling sensors now needs an admin account.** If Home Assistant controls your camera.ui sensors, make sure the integration uses an admin's API token; a viewer token can only watch from now on.

- **Snoozing detections no longer risks losing them for good.** After a snooze, disable or a manual frame-worker stop, the worker no longer followed the camera: a stream hiccup later and detections stayed dead until a server restart, with "Failed to reconcile sensor triggers" timeouts in the log. Quick snooze toggles could also tangle the stop and start of the detection process, and a detection process that never finished starting now retries instead of hanging.

- **Uninstalling a plugin from its own page returns to the plugin list.** Before, the page of the removed plugin stayed open.

- **Changing a camera through the API by its id works.** The request reported success but changed nothing, only the camera name worked.

- **The desktop app no longer pushes the timeline header under the top bar.** On the camera page the date row sat half hidden behind the window buttons.

- **The updates page notices the next update after an update.** Once something was updated, a later release of the same component hid behind the green check of the finished one until the next restart, the page claimed everything was up to date while Manage listed the new version.

- **A stream no longer comes up without video after a restart.** When a viewer connected in the same moment its camera stream was starting or reconnecting, it could end up on a feed that carried audio but never a single picture, and stayed that way until the next restart. Recordings were hit hardest: one resolution kept recording, the other silently stopped, and scrubbing the timeline reported "No recording". That timing hole is closed. As a safety net the recorder also reconnects on its own if a feed ever stays without video for half a minute, and says so in the log. Needs the NVR plugin 1.3.20.

- **Live audio reaches every viewer and stays up.** The second viewer of the same camera got no sound, and a running view lost its sound as soon as any other viewer joined or left. Audio now reaches everyone, survives viewers coming and going, and comes back on its own after a short outage instead of staying silent until the view was reopened.

- **Switching a camera's microphone on no longer needs a restart for sound.** The stream notices the new audio track within seconds and picks it up on its own. Sessions already running carry it from their next reconnect on.

- **A Tapo camera can no longer freeze its stream for good.** One malformed piece of data from the camera wedged the feed permanently: frozen picture, no recovery until a restart. The feed now reconnects on its own.

- **A parked car no longer stretches events.** The detector blinking on something that never moved, parked cars at dusk mostly, could hold an event open for a minute after the action was over, and an episode built from it got a long empty tail in its clip, sometimes cutting out the actual moment. Such a flicker now counts as scenery within seconds and its later blinks stay silent.

- **Line crossings fire on the drawn line.** The check watched the direction arrow instead, so a real crossing went unnoticed while something moving near the arrow could report one it never made.

- **The detection trace skips the quiet stretches.** A long event with barely any real activity, a camera OSD flickering at night say, filled the trace with frames where nothing was found. Only a few of those around each activity are kept now.

- **Episode cuts keep every stop and open where the story starts.** A short crossing of the yard could vanish from an episode entirely, and when people stood at the door while one of them was already in the yard, the episode opened with the yard instead of the door. Needs the NVR plugin 1.3.22.

- **Two views of the same camera no longer fight over the picture.** A live card next to the open dialog, or the same camera in two grids, made one of them stutter while they pulled the stream back and forth. The second view now opens its own stream.

## [2.1.13]

### Added

- **Every event keeps a detection trace.** Open it from an event on the recordings page: the frames the detector worked on, each with the objects, tracks and readings it found on it, pulled straight from the recording. The trace can be exported for a bug report. Frames need a recording of the event; without one the detection data still shows. Needs the NVR plugin 1.3.19.

- **Episodes explain themselves.** The trace icon on an episode shows every event that was a candidate and why it stayed or went, how the events were linked, both AI passes with the pictures and text the model got and what it answered, and the cut. The bundle download packs it with the clip for a bug report.

- **Episode cards play on hover.** Resting on an episode card plays its cut the way the player would: each camera in turn, with the camera name and time shown. Holding the card does the same on the phone.

- **camera.ui cards for Home Assistant dashboards.** A camera card that shows the snapshot tile from the home view or the full live player, an events strip, and a camview view as a widget with drag and drop. A click opens the camera.ui dialog with the timeline, right inside Home Assistant. The cards are served by your camera.ui server, so they always match it, and keep working from a local copy while the server is down. Card access is admins only by default; the integration settings can open it to all users, with an optional viewer token. They replace the integration's old built-in cards: the camera card switches over by itself, the old grid card is gone, rebuild those dashboards with the view card. Needs the Home Assistant integration 0.4.0.

- **Recordings in the Home Assistant media browser.** Events with a recording and a detection appear under camera.ui, by camera and day, with thumbnails; a click plays the clip right away while it is still being exported, and any entry can be sent to a TV or Chromecast with `media_player.play_media`. Needs the Home Assistant integration 0.4.0.

- **Camview cards can show the whole picture.** "Fit inside" joins keep, crop and stretch: the entire frame stays visible, with black bars where the card has a different shape.

- **Stream and connection timeouts per source.** Two new fields in the source settings: how many seconds without video the stream is given before it reconnects, and how many seconds the camera gets for each connection step. Raise the second one for cameras that wake up slowly. Plugin sources come with 60 seconds, since their plugin already watches the camera itself; direct camera sources keep the 5 second default.

### Changed

- **Streams default to Auto.** New cameras start with streaming mode Auto, which picks the transport the connection supports best. The small embedded players, the zone editor, shortcut previews, the floor plan hover and the event dialog, always use Auto now instead of forcing WebRTC; the camera view keeps following the camera's setting.

### Fixed

- **Home Assistant cards reconnect after a Home Assistant restart.** They kept failing and filled the Home Assistant log with failed logins. Needs the Home Assistant integration 0.4.0.

- **A camera on shaky WiFi no longer loses a whole minute over a few seconds of hiccup.** Every stage of the pipeline gave up after 5 seconds without video and reconnected on its own, so a short stall turned into a reconnect cascade with 20 seconds of nothing and a "disrupted" band on the timeline. Plugin streams and the analysis now wait out a stall; the recording gets a hole as long as the stall itself, nothing more. Needs the NVR plugin 1.3.19.

- **Adopted sensors survive plugin and server restarts.** camera.ui keeps the list of adopted sensors now; a plugin cannot lose it anymore. Entities adopted with the Home Assistant plugin 1.0.11 show up as discovered once more after this update, adopt them again. Needs the Home Assistant plugin 1.0.12.

- **Home Assistant notifications carry their picture now.** The image link only worked inside the LAN, so phones away from home showed text-only notifications. Needs the Home Assistant plugin 1.0.12 and integration 0.4.0.

- **Notifications through the Home Assistant plugin arrive once.** The plugin treated Home Assistant's catch-all service, the phone's own service and the phone's notify entity as three targets, so one push showed up three times on the same phone. Needs the Home Assistant plugin 1.0.12.

- **Renaming an entity in Home Assistant keeps the sensor.** Camera assignments, automations and history stay with it.

- **A sensor deleted at its source says so.** It stays in camera.ui, marked "removed in Home Assistant", until you delete it; nothing disappears on its own. The sensors page also tells "unavailable" from "not connected" now, and discovered sensors can be adopted in bulk.

- **A desktop worker reaches a server master without typing the port, and a failed pairing says why.** Without a port the worker knocked on the desktop port instead of 3443, then restarted five times and only showed "keeps exiting". A wrong address, port or code now goes straight back to the setup screen with the actual reason.

## [2.1.12]

### Changed

- **WebRTC uses one port for UDP and TCP.** Video ran over a random UDP port per connection, so a firewall or a Docker port mapping only ever let TCP through. Everything now goes through 2004 (UDP with TCP as fallback), existing installs are switched on the next start.

### Fixed

- **The streaming service finds camera.ui's own certificate again.** Freshly issued certificates were written next to the old location instead of into the `certs` folder, so go2rtc and the worker link could point at a file that was not there, which showed up right after removing your own certificate.

- **Streams, recordings and detections no longer slow each other down.** Every video stream in a process waited for its camera data on the same handful of worker threads, so with several cameras active they starved each other: HomeKit live views drifted behind real time and froze, on macOS the Home app dropped the stream, and browser live views, snapshots and detection could stall the same way. Each stream now reads on a thread of its own.

- **Choosing a server address no longer cuts off local WebRTC.** The selected addresses also limited the network sockets the streaming service listens on, so a browser that reaches the server another way (a proxy, another VLAN, IPv6) could only play in MSE mode. The addresses now only decide which of them the browser is offered; the old limit is removed on the next start.

- **Scrubbing close to live no longer hitches.** Dragging the timeline within the last minute rebuilt it once a second and could nudge the strip under your finger. It now stays put until you let go.

## [2.1.11]

### Added

- **Two-way audio can be switched off per source.** Next to "Mute audio" each source now has "Disable two-way audio". The microphone button disappears for that source and the talk channel is no longer offered to any client.

- **Sensors are found first, added by choice.** A plugin facing a large outside inventory, like Home Assistant with hundreds of entities, no longer imports everything it understands. The sensors page gets a Discovered section listing what was found with name, type and room; a click and a confirmation add a sensor, deleting it tells the plugin to stop importing it. Needs the matching plugin update.

- **Draw your home: the floor plan.** The new view under Manage maps levels, rooms, doors and stairs, with cameras, their view cones and sensors placed where they stand. Activity lights up the cones, hovering a camera shows its live picture, sensors show state and controls right on the plan, and a toggle hatches the ground no camera sees. What you draw becomes knowledge: walking times decide what belongs to one episode, unrelated things at the same time become separate episodes, titles name the places, and descriptions know how your rooms connect. Two cameras on the same room give the episode player a second angle to flip to, and the recordings filter gains a room select. The camera groups setting is gone, every camera takes part. Needs the camera-ui-nvr update.

- **Your own certificate, without a reverse proxy.** Settings → System takes a certificate and key and serves them for the names they cover, so the browser stops complaining on your domain; the apps keep verifying camera.ui's own certificate. All certificates now live in a `certs` folder instead of paths in the config file. Renewals apply as soon as the files change, only the streaming service asks for a quick restart.

- **Recordings show all cards, only events or only episodes.** The new switch at the top of the filter sidebar picks one of the three. Episodes have no detections of their own, so in that view only camera and time range narrow them down.

- **Detection settings can go back to their defaults.** Every section in the camera's detection settings (motion, object, audio, face, license plate, sensors) has a reset button next to its heading.

- **The zone settings say what they mean.** Info icons explain when something counts as inside, what the face options do, how "detections inside" is counted and which crossing direction a line watches.

### Fixed

- **The browser stops asking about the certificate after every restart.** When the internet provider handed out a new IPv6 address, the next start issued a new certificate and the exception stored in the browser was gone. Public addresses are no longer baked into the certificate or offered to the apps unless you pick them under Server addresses; the log now says when and why a certificate is issued.

- **The apps use the local address from Settings → Remote.** With the server in Docker the apps only tried the container's own addresses and then went out through the tunnel, the address entered under Network never got a try. It is now the first local candidate on every path the apps discover the server on.

- **Saving a source change reconnects everyone to the new source.** Open players, the recorder and the detection stayed on the old stream until they reconnected on their own. Now they are reconnected right away, a saved change is live within seconds. Needs the go2rtc build that ships with this release.

- **A new camera source can be renamed after picking a name that is already taken.** Typing an existing name locked the field, so the only way out was deleting the source. Saved sources keep their name locked, and a duplicate name now shows an error under the field.

- **A zoomed picture stays zoomed while you scrub.** Zooming into the live view or a recording and then moving the mouse to the timeline reset the zoom. The crop now holds until you double-click the picture or zoom back out.

- **Importing hundreds of sensors no longer floods the log with timeouts.** On a large Home Assistant setup the first sync fired every registration at once, and on a server still starting up most of them timed out before the next sync repaired it. Registrations are now paced, and a failed value update logs one quiet line.

- **Long outages stay visible on the timeline.** A camera offline for hours showed no disruption band near live; the band appeared and disappeared while scrolling. It now shows wherever it covers, including the running outage up to the live edge. Needs the matching NVR plugin update.

- **Detection events can no longer run forever.** A hiccup at the wrong moment could leave an event open for days: the timeline showed motion up to the live edge while every detector sat idle. A stuck event now clears itself within a minute, and leftovers from crashes are closed on restart.

- **The timeline no longer stalls and jumps while watching close behind live.** Playing a recording a minute or two behind the live edge froze the timeline for up to a minute while the clock kept counting, then it caught up in one jump, roughly every quarter hour.

- **Auto streaming mode actually falls back.** Auto only ever tried WebRTC, so on networks that block it the live view stayed black even though MSE worked fine. It now races both, skips WebRTC when the codec cannot travel through it and switches to MSE when a connection carries no video.

- **Auto streaming mode no longer keeps a second stream running.** Once WebRTC played, the MSE stream it raced against kept flowing in the background for the whole session, doubling the bandwidth of every live view on auto. It is now stopped the moment WebRTC wins. Needs the go2rtc build that ships with this release.

- **Episodes end when the action ends.** A parked car or a sitting cat kept an episode and its clip running minutes after everyone left. Story, player and push clip now stop with the last real activity. Needs the camera-ui-nvr update.

- **Deleting a camera takes its sensors with it.** Sensors a plugin provides for a camera (battery, doorbell or motion of an imported Eufy camera, for example) stayed behind greyed out in the sensors view after the camera was removed. They are deleted with the camera now; standalone sensors that were merely assigned to it only lose the assignment. Open sensor views also drop a deleted sensor right away instead of after a reload.

- **Snapshots are current again after the app was in the background.** The home view showed pictures that were hours old until the camera's refresh interval came around. It now fetches a fresh one right after reconnecting.

- **License plates are read again.** Every plate was thrown away as unreadable, whatever the camera saw; no read ever cleared the confidence set in the camera's detection settings. Needs the matching ML plugin update.

- **A stopped plugin no longer looks like an empty archive.** While the NVR plugin restarts or updates, recordings and events claimed there was nothing recorded. They now say the plugin is not running and fill themselves as soon as it answers again.

- **Picking a name for a face shows the names you already have.** The field opens the full list instead of waiting for you to type enough of a name; a new name still just gets typed in.

- **Shortcuts near the bottom edge are clickable again.** The player control bar swallowed every click in the bottom strip, even where it has no buttons, so a shortcut placed there could not be pressed. The bar now only catches clicks on its actual controls.

- **The update dot disappears after an update run.** It kept sitting on the Updates entry in the navigation although the page already said everything was up to date. A plugin that was not running while it got updated still reported its old version.

- **The Plugins page holds still during an update run.** Plugins are stopped while the run goes on, so start, stop, restart and "Update all" are disabled with a note instead of failing.

- **The update banner names the plugin**, not its package name.

- **Episode downloads no longer fail while the export is still being prepared.** An episode export assembles clips from several cameras before the file appears; the download gave up after 5 seconds and answered "not found", and a retry was rejected too. It now waits as long as the export is actually running.

- **Bare-metal installs no longer hang silently.** Two causes could leave the install waiting until it timed out: a leftover temp folder owned by another user, and a Node installed via snap, nvm or a custom prefix that the service could not find. Both are fixed, a failed start exits with a clear message, and the install output points at `journalctl` for logs.

- **Downloading a backup works again after an upgrade from v1.** The old theme setting made the export fail with "dark is not valid JSON".

- **Detection uses the second stream when hardware decoding is on.** Event pictures and full-resolution detection could stay on the low stream although the machine decodes in hardware, and the second stream stayed open while the camera was idle.

- **The recordings card on the camera page shows every activity on its own.** An event with several activity phases got one collapsed card there; now each phase gets its own card, like on the Recordings page. Every card also carries the time of the moment it pictures instead of the event's start.

- **The action button comes back as soon as you scroll up.** On Home, Recordings, Faces and the other lists the round button in the corner disappeared while scrolling and only returned at the very top. It now hides on the way down and shows again after a short scroll up, like a browser toolbar.

- **The reindex button stays out of the recordings sidebar.** It sat on top of the sidebar while that was open over the list.

## [2.1.10]

### Added

- **Playback picks the best available quality by itself.** The new playback source setting defaults to Auto: a hole in the high recording plays the next quality that has footage, with a badge, and switches back once high resumes. Needs the camera-ui-nvr update.

- **Outage bands match the footage.** Bands start where the recording actually ended and close where it resumed; reconnect blips under 15 seconds paint no band. An outage that rolls through phases (one stream lost, then all, then back in steps) shows each phase in its own color and names the length of the whole disruption instead of the offline part alone.

- **The timeline tells outages apart.** If only the high stream stops recording, a "recording without high" band shows instead of offline; offline means the camera records nothing.

- **Timeline data arrives with the first frame.** Opening playback from a push no longer shows video next to an empty timeline.

- **Player settings live in one place.** Streaming mode, streaming source and activity mode moved into camera settings → interface; picture-in-picture sits in the control bar.

- **Detection looks where the movement is.** Detection zooms into the moving regions at full resolution instead of squeezing the whole picture into the model, so a distant car or a cat at night arrives big enough to be recognized. The Metrics view counts the zooms.

- **Parked objects show on the live view.** Settled objects appear as dimmed boxes with a timer, without triggering events or notifications.

- **Confidence per object type.** Person, vehicle and animal each get their own confidence in the camera settings; automations can set each one.

- **Smart-camera events get framed pictures.** Cameras that report detections without coordinates (Reolink AI, ONVIF) get the moving region framed instead of the whole scene.

- **Audio detection needs no plugin settings anymore.** YAMNet listens for the standard sound list and follows the camera's audio confidence; its own settings are gone.

- **The search index rebuilds after a model change.** A reindex button in Recordings re-embeds old events in the background; search keeps working, current events are skipped. Needs the camera-ui-nvr update.

- **Search percentages tell the truth for every CLIP model.** Match scores are scaled per model, so a strong match reads high whatever model is selected and the score filter no longer hides good matches. Needs the camera-ui-nvr update.

- **Every update in one place.** The new Updates page lists server, plugins and workers with versions and release notes; "Update all" runs them in the right order.

- **The desktop app updates from anywhere.** A desktop-app server or worker shows up on the Updates page like any other install: one click downloads the app update, installs it and relaunches. Needs the desktop app update; older apps keep updating locally.

- **The beta channel reaches the desktop app.** The toggle in Settings → System switches the app's update feed too, and a beta server pulls its desktop workers onto the matching beta.

- **Settings → System manages, the Updates page updates.** The update buttons moved out; version display, restart, installing a specific version and the beta channel stay. Update notifications and the red dot lead to the Updates page on every client.

- **The app says how it is connected.** A short notice shows whether the connection went over the local network, the internet or the cloud, and again whenever the path changes.

- **The detection table can be copied.** A copy button puts both views for every camera on the clipboard as text. The benchmark dialog starts empty and got a select-all button.

- **Metrics tabs switch with a swipe.** Overview, Cameras and Storage swipe left and right on the phone.

- **The console follows new entries.** New log lines scroll into view as they arrive, unless you scrolled up.

### Fixed

- **Cancelling a selection puts you back where you were.** Leaving export or delete mode always jumped to live, even when you had scrubbed to a spot beforehand. It now returns to that spot, paused or playing as before; only a selection started from live goes back to live.

- **Export and delete selections open sane.** Starting a selection while zoomed all the way in could place the two handles on top of each other or swapped, sorting itself out only after touching one. The selection now always opens as a proper range, and near the live edge it grows backwards instead of reaching into the future.

- **The fine scrubbing hint stays out of the way.** It no longer floats below an empty spot when the date button is hidden, and it disappears while an export or delete selection is active.

- **Timeline scrubbing is smooth on the phone.** Dragging on iPhone moved in visible little steps; it now follows the finger.

- **Episodes respect the recordings filters.** Type, search, audio, attribute and sensor filters apply to episode cards too, and episodes follow a custom date range.

- **Detection boxes show up in the live view again.** Since 2.1.9 the overlay stayed empty on cameras without object zones, or drew from the wrong one of two detection plugins.

- **Event pictures frame the person, not a spot.** A misread face could zoom onto a shoulder; the picture now frames the whole person. A recognized face also removes its earlier "Unknown" crop.

- **The timeline never jumps on its own anymore.** Gaps and damaged spots used to snap the playhead back into a loop; it now only moves forward.

- **Playback starts where you let go.** No more replaying the seconds before the chosen position.

- **Event previews follow the action.** Hovering a card steps through the clip zoomed to the subject, with a clock for the shown frame; cards without playable footage say "No preview".

- **Fine scrubbing steps forward cleanly.** Slow dragging no longer flickers between neighboring frames.

- **The export selection shows its real duration.** Near the live edge a 10 minute range could read as an hour; the duration sits in its own label now.

- **Events refresh reliably after a reconnect.** Connection blips and view switches during an outage backfill what happened, episodes included.

- **Smart-camera detection gets real event pictures.** With the camera's own detection and a plugin assisting, events carry a proper subject picture in cards, pushes and AI descriptions.

- **PTZ autotracking can be switched on again.** Turning it on failed with a validation error.

- **A worker no longer claims to be connected when it is not.** Startup and later link failures show in the log, with the reason.

- **Metrics show what runs on a worker.** Cameras and plugins on a worker are listed again with the worker's name and its load; the benchmark names the machine and its hardware.

- **Back on WiFi means back on the local network.** The app returns to the local path within seconds instead of staying on the internet path until the next reconnect.

- **The automation run history is readable on the phone again.** Entries were squashed to a few pixels.

- **The notification list stays open.** Closing a notification's detail view no longer closes the list with it.

- **The same camera event no longer opens twice.** Tapping it again brings the open window to the front.

## [2.1.9]

### Added

- **Object zones can switch off recognition per area.** A zone can now count people and cars without identifying them: pick the area, drop "Recognize faces" and "Read plates", and nothing there is matched against your enrolled faces or read as a plate. Nothing from that area lands in your face list or on an event. Existing zones keep recognizing as before.

- **Alert zones decide which faces and plates notify you.** A zone can now name the people it pushes for, with entries for unknown faces and for anyone enrolled, and the same for license plates. Nothing selected keeps notifying for everyone, as before.

- **Camera notification settings are in the camera.** Push notifications, video in push, sounds, sensors, cooldown and speed sit in the camera settings next to the recording options now, translated and in one place. They start on the defaults, so have a look after the update.

- **Camview decides how the picture sits in the card.** A new button in rearrange mode offers three choices: keep the aspect ratio and live with the black bars, stretch the picture over the whole card, or crop it to fit. The choice is remembered per view and applies to live and playback alike.

- **Apps can reach the server by name on your network.** A new "Local address" under Network takes something like `https://camera.home.lan`, for a reverse proxy or just a nicer name. Apps try it first on the local network and fall back to the IP when it does not answer. Camera streams keep using the IP addresses next to it, so leave those alone.

- **The connection status says how it got there.** An info button next to it opens the details: which way is in use, which addresses were tried, how long each took and why they failed. Handy when the app connects over the internet although the server sits in the same network. One button copies the whole thing for a support message.

- **Resizing a card shows its size.** While dragging the handle, the card's pixel size sits in its top left corner.

### Changed

- **The camera metrics show what detection actually costs.** The Cameras tab has its own detection table now: decoding, scaling and tracking, and the way to the detection plugin and back, each per camera. A second view lists the time spent inside every detector, from motion and objects to faces, plates and CLIP, and names the model and the device it runs on. Numbers can be reset, and a benchmark loads the detector with test frames across the cameras you pick and reports detections per second.

- **Line crossing dropped the package label.** Lines that only watched for packages are removed on update.

- **Detection confidence is set on the camera only.** The ML plugins no longer carry their own confidence thresholds. Object, face and plate detection follow the value in the camera's detection settings, and a change applies immediately. Needs the matching plugin update.

- **The face match threshold is set per camera.** It used to sit in the NVR plugin and applied to every camera at once. It now sits in the camera's detection settings under the face confidence, so a camera that looks down the street can demand more certainty than the one at the door. If you had changed the value in the plugin, set it again here. Needs the camera-ui-nvr update.

- **License plates got a second setting.** Finding a plate in the picture and reading its text are two different jobs, so each has its own confidence now. Your current value stays on the reading side, where it always applied.

- **The AI no longer invents names and plates.** It read them off the picture, so a description could name a plate the plate recognition never confirmed. It now only uses what was actually recognized. Needs the camera-ui-nvr update.

- **Zones dropped the include/exclude mode.** Every zone now simply means "only what is inside here counts", which is what almost everyone used it for. Zones that were set to exclude are removed on update, so if you had one muting an area, check that camera. To keep an area out of detection entirely, use a privacy zone with detections dropped.

- **Rearranging camview is calmer.** Every card now carries a faint outline so you can see the slots, and the motion glow stays off while you are moving cards around.

- **Update notifications name the version and say when it is a beta.** They used to read "New camera.ui update available" and nothing else.

### Fixed

- **A working tunnel is no longer swapped for a throwaway one.** camera.ui checked its own public address by calling it from the server, which fails on setups where the machine cannot route back to itself, for example with split DNS or a router without hairpin NAT. A Cloudflare tunnel now reports its own connections instead, and a custom domain is only given up when it stops resolving publicly.

- **A named Cloudflare tunnel comes back on its own.** If the tunnel was briefly unreachable, camera.ui switched to a Quick Tunnel and stayed there until a restart. Only a custom domain was ever checked again. Both are now.

- **Connecting your own Cloudflare domain gets used once it is up.** After the browser login the tunnel started correctly, but camera.ui kept handing out the temporary Quick Tunnel address next to it and left both running. It now switches over as soon as the tunnel connects. Setting it up while a Quick Tunnel was running could also cut the browser login short before you had a chance to authorize.

- **Zones stay on the picture.** In a wide dialog the editor let you draw into the black next to the image, and those points ended up somewhere else than where you put them. The drawing area is now the picture itself. Zones drawn that way sit a little off, so give them a look.

- **Detection types are translated everywhere.** In the zone editor and the camera automations they showed up in English regardless of the language.

- **Drawing zones no longer gets stuck.** Deleting a zone while drawing it, or switching to another zone type in between, left the editor in a state where clicks did nothing, and it could remove a zone from the tab you switched to.

- **Camview keeps every camera in its template slot.** In a template that was not filled completely, the cameras slid up to the top and the lower rows refused to take a card, as if something invisible sat there.

- **Running a beta with the beta channel switched off no longer leaves you stuck.** The sidebar showed a dot for the newer beta, the system page offered nothing to install.

- **Cameras that report motion themselves no longer miss the first seconds.** With a Reolink or Eufy sensor the detection had to open the stream first and only saw the scene a second or three later, long enough for a car to be gone again. It now looks at the picture right away, as long as Hot mode is on for the source.

- **The picture in a push is no longer a narrow square for android.** It arrived cut to a square and shrank the notification, then jumped to full size as soon as the clip frames loaded. It now has the same shape as the frames. Needs the camera-ui-nvr plugin update.

## [2.1.8]

### Added

- **Privacy zones hide what you don't want to see.** Draw an area in the new Privacy tab and camera.ui covers it in black, in live view, in playback and in every picture it produces. Per zone you pick whether detections inside still count. The recording itself, RTSP and HomeKit still show the area.

- **The zone editor has one tab per purpose.** Motion, Objects, Alerts, Privacy and Line crossing, each with only the settings that kind needs. Existing zones are split up automatically.

- **The camera action in automations reaches more settings.** New: which streams it records, the object timeout, and for PTZ autotrack the tracked object types, the return to home and the minimum confidence. So "record just the main stream while the disk is full" is an automation now.

- **PTZ autotracking can be told how close and when to follow.** Two size limits stop the camera from chasing specks in the distance or someone standing right at the lens, where the picture says nothing anyway. An optional time window runs it only between two times, for example at night.

- **Automations can mute a single camera's notifications.** The notification action now applies to everyone, one camera or one user. Muting a camera stops its push while every other camera keeps notifying, and its events still show up in the app and on the timeline. Handy for silencing the street camera during the day and turning it back on at night.

### Changed

- **Object and alert types are picked in the zone editor now.** The Objects tab says what a camera detects and where, the Alerts tab what may notify you and from where. The lists in the camera settings and in the recording settings are gone, and a new zone covers the whole image. A camera without an alert zone notifies for everything it detects, so look at that tab if yours got chattier. Needs the camera-ui-nvr plugin update.

- **PTZ has its own controls on the camera, including presets.** Top right of the player there is now a bar with the home position, the positions saved on the camera and the switch for the pan/tilt/zoom controls. It appears on hover like the rest of the player controls and replaces the PTZ entries in the three dot menu.

- **NVR Recording settings save again when a dropdown was never touched.** An option list nobody had picked from counted as an invalid entry, and since the whole page is checked at once, every save button on it stopped working.

- **Camview only shows the slots you actually filled.** Pick the 10 slot layout for 8 cameras and you get 8 tiles instead of two dark boxes you cannot get rid of. The free space goes to the remaining cameras, and while assigning cameras the empty slots are back so you can still drop into them.

- **The navigation keeps its logo and your profile in place.** Only the list of entries in between scrolls now, so the way out is always where you left it. Same in edit mode, where reset and done stay at the bottom, and dragging an entry towards the top or bottom of a long list now scrolls along.

- **Sensors show the id they carry in the system they come from.** Two sensors with the same name are hard to tell apart, so the sensor list, the table and the edit dialog now show the source id underneath, for Home Assistant entities that is the entity id. The search finds sensors by it too.

### Fixed

- **The animated Android notification is readable now.** The frames ran at triple speed and shared their width with the still picture, so you could hardly tell what happened. Each frame stays up for a second and the animation uses the full width. Needs the Android app update.

- **Android notifications no longer cut the AI description off after one line.** The expanded notification ended the text in "…" whenever a picture was attached. It wraps onto several lines now, with the picture underneath. Needs the Android app update.

- **The PTZ camera stops rocking back and forth when someone stands still.** A standing person makes the detection box breathe, and the camera chased every twitch, up and down or left and right. It now only turns for an offset that holds across several frames, and the motion prediction fades out as the target slows down.

- **An object zone without a single selected label no longer blocks everything.** Clearing the labels used to drop every detection on the camera. The zone now applies to all types instead.

- **Cameras that report a detection without a position get through their zones.** A camera that only says "person" gives no location, so a zone set to "object fully inside" always dropped it. Those reports skip the zone check now.

- **Desktop app: the last entry in the settings navigation is fully reachable again.** The list stopped a bit short, so "System" at the bottom stayed half cut off. The filter sidebar in the recordings had the same problem.

- **Desktop app: the edit button in the navigation works again.** Clicking it, or the camera.ui name next to it, moved the window instead of opening the edit mode.

## [2.1.7]

### Added

- **Cameras can limit which object types get detected.** A new label picker in the camera's object detection settings drops unwanted types entirely, on the frame worker as well as for camera-reported objects. Empty means all.

- **Alert zones: detect everywhere, get notified only where it matters.** The zone editor has a third tab: draw a zone and pick the object types it should alert on. As long as a camera has an alert zone, it only notifies for those types and only from inside the zone, so the road keeps landing on the timeline while only the driveway rings your phone. A type that should notify anywhere gets a zone over the whole image. Detection and recording stay untouched. Needs the camera-ui-nvr plugin update.

- **Android pushes animate now.** With Video in Push on, the expanded notification cycles through frames of the clip, an episode push shows the camera switches of the whole story. Needs the Android app update.

### Changed

- **The camera metrics fall back to an average instead of showing nothing.** In Metrics, Cameras a quiet minute left most columns at "-" or 0. When the last minute had nothing to measure, the value now comes from the whole run since the camera started, marked with a ~.

- **A zone now only applies to the labels selected on it.** Labels you deselect pass that zone unfiltered instead of being blocked across the whole image. This fixes zones silently disabling other detections: an exclude zone no longer kills the remaining labels everywhere, package detection survives having zones, and camera-side motion sensors work again next to an object-only zone. To drop an object type completely, use the new label picker in the camera settings.

### Fixed

- **The app notices when push notifications stopped reaching this phone.** After reinstalling the app the phone could go quiet without saying so, and it only came back if you happened to open the notification settings and tap Sync. The app now checks with the server itself, repairs it in the background where it can, and otherwise shows a note with a Fix button on any screen. The settings also stop asking for a re-sync when everything is fine. Needs the camera-ui-nvr plugin update.

- **Updating the desktop app from inside the app works on Windows again.** The Update button in the system settings brought up the splash and then sat on "Starting…" forever, and the update only went through after closing and reopening camera.ui. It installs right away now.

- **Filtered recordings stay filtered when new events come in.** A live event no longer jumps to the top of the recordings list when it doesn't match the active filter.

## [2.1.6]

### Added

- **Pushes play video now.** Turn on "Video in Push" for a camera and its pushes carry a short clip of the recording instead of just a picture: the iPhone plays it right in the notification, the in-app notification opens with a player, Android keeps the picture and jumps into the clip on tap. An episode push plays the whole story, switching cameras exactly like the episode player; the episode settings pick when (off, following the camera settings, or always). The clip streams from your own server and stays end-to-end encrypted like the rest of the push, the cloud never sees a frame. Uses the lowest recorded quality, off by default. Needs the camera-ui-nvr plugin update and the app update.

- **The cameras page is there for every user.** Users get the camera list with a tap straight to each camera, on the phone as the fifth tab. Discovery, adding and camera settings stay with admins.

### Changed

- **The Adminpanel became Metrics.** Three tabs now: Overview keeps the system and process tables, Cameras shows what each camera is actually doing (decoded FPS, analyses per second, how often something is going on, inference time and the detections of the last minute), Storage holds the storage ring and the per-camera usage that used to live in the recordings settings. The recordings settings keep license and configuration only.

- **The logged-in users table moved to Settings, Users.** User management and the active sessions with their sign-out button now live in one place.

- **Workers say when they need an update.** An outdated worker shows the same dot on the Workers entry that the server and plugins already use.

- **One push instead of a push flood with Moments on.** A camera with AI Moments no longer stacks the detection alert, the name update, the picture update and the AI summary; the AI description itself is now the camera's push. The timing sits in the camera's GenAI tab: one push per moment (default), or one per event. If the AI does not answer in time, the normal detection push arrives instead. Doorbell and alarms stay instant, and cameras without Moments keep their pushes as before. Needs the camera-ui-nvr plugin update.

### Fixed

- **Silent push updates are truly silent now.** A push that replaces an earlier one, like a better picture or a recognized name, no longer wakes the iPhone screen or slides a banner over what you are doing. It updates the existing notification quietly.

## [2.1.5]

### Added

- **The navigation is yours to arrange.** A pencil at the top of the sidebar starts edit mode: drag pages into another order or another group, hide single settings pages with the eye, done with the check. The settings pages can join the sidebar as their own group, and every group can be made collapsible, both in Appearance. The layout is saved with your account, so it follows you to every browser and device, and a reset brings back the default.

- **The timeline filters by zone.** The filter menu in the camera view can now do what the recordings list below already did: mark areas on the camera picture, and the timeline and the detections tab only keep events with a detection in those areas.

- **A stretch of recording can be deleted from the timeline.** Admins tap the red trash button next to the timeline filter, drag the red range and confirm: the footage and the events in it are gone for good. Deletion is per minute, the minute being written stays untouched, and open apps drop the deleted range live. Needs the camera-ui-nvr plugin update.

- **Export and delete live on the timeline now.** Both sit as buttons next to the filter instead of hiding in the camera menu, on the phone too.

- **An object timeout for smart-camera detection.** Cameras whose own AI acts as the object sensor sometimes report a detection but never the end. The camera's detection settings take a timeout now (default 15s) after which such a detection is considered over; an end report from the camera still closes it immediately. Frame-based detection ignores the setting.

### Changed

- **The sidebar is grouped by purpose.** The daily pages sit on top, a labeled Manage group holds cameras, sensors, faces, automations, plugins and instances, and a collapsible System group keeps the diagnostic pages. Settings split into Personal and System sections, the phone menu follows the same grouping, and logging out no longer needs the expanded sidebar.

- **Editing shortcuts starts on the picture.** While shortcuts are shown, a pencil sits on the camera picture; tapping it starts moving and arranging them. The entry in the camera menu is gone.

### Fixed

- **Episodes show for every user.** Accounts without admin rights got endless loading instead of episode cards; the episode mosaics, fine scrubbing in the player and the episode export were affected the same way.

- **Shortcuts near the player controls can be used again.** A shortcut placed in the lower part of the picture was swallowed by the player controls: taps opened the controls instead, and while editing it could never be picked up. Shortcuts win now where they sit, the controls keep working everywhere else.

- **Exporting from the horizontal timeline works.** The export mode could be turned on there but never showed the range handles or the export button, so exporting from the phone's landscape view silently went nowhere. Both are there now, with draggable handles like on the vertical timeline.

- **Episode cards stay in place while scrolling.** Episodes older than the loaded events kept collecting at the end of the list, so scrolling the home moments or the recordings view showed the same episodes again and again. They now appear only once their place in the timeline is reached, and no longer pop up before the recordings have loaded.

- **The episode timeline keeps every camera bar inside the strip.** A very short pass right at the end of an episode could stick out past the right edge of the timeline.

- **Cameras using their own AI as the object sensor get their events back.** With a smart camera's detection (Reolink AI, ONVIF and similar) selected as the object sensor, 2.1.4 recorded only short motion events and no person or vehicle detections at all. Frame-based detection (Coral, OpenVino, ...) was not affected.

## [2.1.4]

### Added

- **Several cameras, one story.** When cameras see the same activity around the same time, the AI bundles the sightings into one episode with a title and a short story. Episodes show up on the home screen and in the recordings view as mosaic cards, and recordings that belong to one can open it. The episode player runs the whole sequence and switches between the cameras on its own, with a strip below to jump around. Also on the Apple TV app. Works when AI descriptions are enabled.

- **A zone can require the whole object.** Every detection zone has a mode now: object touches the zone, as before, or object fully inside the zone. The strict mode stops a car that only clips the edge of your driveway zone from triggering it.

- **A face can be ignored for good.** Unknown faces and whole groups in Faces have an ignore button now. The mail carrier you deleted every week stops coming back: new sightings of an ignored person are dropped right away. Ignored faces sit in their own list at the bottom of the page, restoring one lets the person show up again. Needs the camera-ui-nvr plugin update.

- **Camera sensors can drive automations.** Motion, object, face, license plate and classifier sensors from your cameras now show up in the sensor trigger and the sensor state condition. Face sensors carry the recognized names, license plate sensors the read plates and classifiers their labels, a bird classifier for example the species, so an automation can react to a specific person, car or result. Several at once are kept as a list, and matching ignores upper and lower case. The sensor history lists the recognized names, plates and labels with the time they appeared.

- **Home lists every moment of an event, the way the timeline does.** A visit that pauses and picks up again gives you one card per phase, each with its own picture and time. Before that, a whole event shared a single card.

- **The Apple TV app says what to update.** With a server or recording plugin older than the app needs, it shows a clear screen naming the update instead of empty lists and missing pictures.

- **Flip through a recording card's pictures in place.** When a moment has more than its scene picture, a recognized face or a read license plate, the card gets arrows to browse them right there, with the name or plate shown. The small tiles below mark the shown picture and jump straight to one. The moment cards on the home screen get the same arrows, kept lean: visible arrows say there is more, the details appear on hover.

- **Hold a card for the video preview on the phone.** The short preview that plays when hovering a card on desktop now plays on touch devices while the finger rests on the card; letting go stops it, a normal tap still opens the event. Works on the home screen moment cards and in the recordings view.

- **Own instructions for AI descriptions.** The recording plugin settings take free-text guidance for moment descriptions and episode stories separately, added on top of the built-in prompt. The AI settings are split into GenAI (provider), Moments and Episodes groups for that.

- **One AI summary push per event.** The AI description no longer replaces the notification after every moment; the texts collect and arrive as one summary once the event stays calm for a bit, or when it ends. The first push for a person and the name upgrade stay as fast as before, and tapping the summary opens the start of the event.

### Changed

- **A card shows the time of the picture on it.** A card could read 08:01 while its picture was taken at 08:28, somewhere in the middle of a long event. Clicking it now starts playback a few seconds before that moment, and it works the same way on the home screen, in the timeline and in the recordings view.

- **The detection rate setting is gone.** How often a camera is analysed follows what is happening in front of it, so a fixed number only got in the way. Your old value is dropped on update, nothing to set. The high quality snapshots switch is now called main stream analysis and keeps its setting.

- **Events follow the scene instead of a stopwatch.** An event ends when the scene is quiet, not after a fixed countdown. Someone who stops for a moment or is briefly hidden keeps their event instead of starting a second one, and a parked car no longer holds an event open or takes over its picture. When that car drives off, it counts as activity again.

- **Detection keeps hold of people in poor conditions.** Bad light, a partly hidden person or quick movement used to split one visit into several events with several notifications. It stays one visit now.

- **Grouped recordings show what else happened in the event.** The other moments sit as small previews on the card and are visible without hovering, and each preview opens its own moment. Repeats of the same picture are gone.

- **The recordings view remembers your grouping choice.** Grouped or split into moments is saved with your account now and follows you across devices. Split cards show their place in the event, like 2/3, and pointing at one highlights the other cards of the same event.

- **The rescan button in Faces moved up.** It sits at the top of the page now, like the view options button in Recordings, and on the phone it lives in the top bar.

- **Camera offline and online notifications open the camera log.** Tapping one now lands on the home screen with the console of that camera open, where the reason for the outage is usually visible. Needs the camera-ui-nvr plugin update.

### Fixed

- **The buttons over the recordings view hide while scrolling.** Scrolling through recordings kept them on screen before, covering the bottom row of cards. In selection mode they stay, as intended.

- **The picture on a push shows the moment the text describes.** Before, it could be one that appeared nowhere else. A push now waits a moment for the right picture instead of leaving without one, and when a better picture follows shortly after, it replaces the push silently instead of buzzing twice. Needs the camera-ui-nvr plugin update.

- **Plugin logos stay with their plugin.** After installing or removing a plugin, the remaining cards could show their neighbour's logo and a freshly installed plugin often fell back to the camera.ui logo until a reload.

- **Long camera names no longer break the layout.** On home screen cards, in the camera view on the phone and in camera lists, a long name wrapped onto a second line and pushed things around. It is shortened with three dots now, everywhere.

- **Saving files from the app works on your home network.** Downloading a recording or an event clip failed with "The operation failed with an error" on a direct connection to the server, because downloads did not use the certificate trust the rest of the app runs on. They do now. The server certificate also covers all server addresses including IPv6 from now on, renewed on its own at the next start.

- **Beta updates are announced everywhere, not just on the system page.** With beta updates switched on, the system page offered the new version while the badge in the sidebar and the notification stayed quiet. The setting now lives with the server instead of in the browser, so every place agrees, and on the mobile app it also picks the channel for app updates. It is per installation now, not per browser, so switch it on once again if you had it on.

- **A running event no longer disappears from the home screen.** Live events could vanish from the camera strip after a few seconds and only came back when the page was reloaded.

- **AI descriptions show up while the event is still open.** The description written for an event only appeared after a reload, so a card you were watching stayed blank. It now arrives on its own.

- **What you see live matches what you find later.** An event on screen and the same event after a reload could show different pictures, because live and stored events came from two different places. There is one source now.

- **Buttons in the settings of Python plugins work again.** Pressing one, "Reset to defaults" for example, failed with a "takes 1 positional argument but 3 were given" error in the log and did nothing. Affected every button in every Python plugin.

- **Downloads take the quality you are watching.** Exporting from the timeline or downloading from the event view always produced the highest quality, no matter which one was playing. Both now follow the picked quality, so a low quality clip stays small. The export dialog under Recordings keeps its own quality choice.

- **Camera shortcuts open at the time you are watching.** During playback, hovering a shortcut always showed the other camera from the moment playback had started, so after a few minutes the preview was minutes behind. It now picks up the position on screen, at the same speed, and opening the camera from the shortcut lands there too.

- **Removing the PiP source of a camera source sticks.** Clearing it reported a successful save, but the old source was still there after a reload, because the cleared field never made it into the request. Changing it to another source always worked.

- **Tapo cameras added over ONVIF have working snapshots.** They offer a third, low quality MJPEG stream that we took as the snapshot source, but the camera only serves two streams at a time, so that source could never connect while the video was running. Snapshots now come from a stream that is already open, which also spares the camera a connection. Cameras you already added are corrected on the next start.

- **Zone edits stick now.** The zone editor saved zones and lines in two requests at the same time, and they could overwrite each other, so a changed zone was back to its old shape the next time you opened the editor, even though the save reported success. Windows setups were hit hardest.

- **Two changes at the same time no longer cancel each other out.** Anything saved in parallel, from a phone and a browser at once, or by the server itself while you were editing, could quietly lose one of the two. It affected camera settings, shortcuts and camview layouts, backup and worker settings, share counters and notification history. Every change is written as one indivisible step now.

- **Plugins keep saving when their storage folder disappears.** If that folder is removed while camera.ui runs, a failed restore was one way to cause it, every setting a plugin tried to save failed until it was restarted, with "failed to persist" errors in the log. The folder is recreated on the next save now.

- **Restoring a backup works on Windows.** The restore replaced the database while the server was still using it, which Windows does not allow, so it stopped with a "resource busy" error. The uploaded backup is now put aside and applied during the restart that follows, when nothing is holding the files.

- **Windows: snapshots and streams work again when camera.ui is installed for all users.** In that setup the bundled ffmpeg sits under "C:\Program Files", and the space in that path cut the ffmpeg command in half, so snapshots and transcoded streams died with an exec error. Paths with spaces are handled now, nothing to change in your setup.

- **Opening an event no longer starts the video too late.** A passing car was often already halfway through the frame, and you had to rewind by hand to see it enter. Events now play from a few seconds before the motion that started them, so the beginning of the scene is on screen right away.

## [2.1.3]

**Home Assistant plugin users: update the plugin (1.0.4) and the camera.ui integration too.** The device-flood fix needs all three pieces: the plugin marks imported sensors on its next start, and the updated integration stops exporting them. After updating, reload the camera.ui integration in Home Assistant once so the stray devices disappear.

### Added

- **Events can be deleted from the Recordings page.** A new select mode behind the floating button lets you pick single events, several or all loaded ones and delete them. They disappear everywhere at once, camera events on Home, the timeline and the recordings list, on every open browser. Recorded video stays on disk until the normal cleanup removes it.

- **Bulk actions are single server calls now.** Selecting many cameras, sensors, plugins, automations or instances and deleting, disabling, hiding or updating them sends one request for the whole selection instead of one per item, and reports per item what worked.

### Fixed

- **Sensors imported from a smart home are never exported back to it.** Sensors now remember where they came from, and export bridges towards that system skip them no matter what. This stops the device flood some Home Assistant plugin users saw, where every import re-appeared in Home Assistant as a camera.ui device. Existing setups heal themselves: over MQTT the stray entities are cleaned up automatically on the next start, and for the camera.ui integration one reload in Home Assistant clears them.

- **A car driving past no longer wakes the parked car behind it.** The tracker can briefly hand a parked car's box to a passing vehicle; the parked car then counted as active again, stretched the running event and labelled it, and the next passer-by repeated the show. Worst with motion sensors that report on a timer, where events stayed open for minutes. Waking now requires the object to actually move, not just its box to jump.

## [2.1.2]

**New plugin: Home Assistant.** Imports your Home Assistant devices into camera.ui. Motion, occupancy, contacts, doorbells, smoke, leak and more become sensors you can assign to cameras as detection triggers. Locks, garage doors, alarm panels, switches, lights and sirens come in as controls and can be switched right from camera.ui. Home Assistant notify services (companion app, TTS, Telegram) can be added as notification targets, so camera.ui alerts reach every channel Home Assistant knows. Inside the Home Assistant add-on it connects without any configuration; everywhere else it takes your Home Assistant URL and an access token.

### Added

- **Plugins update with one click, or all at once.** Cards with an available update get a direct update button, no dialog, the card just shows a spinner and clicking it again opens the live install output. A new "Update all" button in the toolbar updates every outdated plugin and reports the result. The dialog with release notes and version picker is still there behind the menu.

- **Plugin installs run through a queue.** Installs, updates and uninstalls now queue up on the server and run two at a time, so updating many plugins no longer floods a small box. Every open browser sees which plugins are waiting and which are running, no matter who started them.

- **The Plugins page has a table view.** A button next to the plus switches between the cards and a compact table with status, version and the full action set per row, update, log and the familiar menu, handy for many plugins. The choice sticks, and both views now also show the package name under the display name.

- **Table page size is adjustable.** Settings > Appearance has a new "Table rows per page" option (5 to 100) that every table follows, plugins, sensors, admin panel and the rest. The choice is saved per browser.

- **Ten new sensor types.** Gas, carbon monoxide, carbon dioxide, heat, cold, vibration, tamper, problem, power and illuminance. Plugins can provide them, virtual ones can be created like any other sensor, and each comes with its own widget, icon and history. The binary ones can start camera events as sensor triggers, and such events stand out on the timeline with the full event bar.

- **The Sensors page catches up with Plugins.** A card view next to the table, switched via the floating buttons, and a select mode to hide, unhide or delete many sensors at once. Sensor icons also light up while a sensor is active, a glowing icon means motion running, door open, light on, doorbell ringing.

- **Detection sensors show their state in the sensor dialog.** Motion, object, audio, face, license plate and classifier sensors had no widget there; they now show a live state with what is currently detected, and audio includes the level.

- **Doorbells ring into the timeline out of the box.** A doorbell sensor that lands on a camera now becomes a detection trigger automatically, so a press starts an event without ticking it under Detection > Sensor Triggers first. Applies to newly added doorbells, existing setups keep their configuration.

- **Server updates restart on their own.** After updating from Settings > System the server now restarts right away instead of waiting for a click on Restart. The interface was not usable in between anyway, now it just comes back on the new version.

- **Plugins can be managed in bulk.** A select button next to the plus starts a selection in both views, then update, enable, disable or uninstall everything selected in one go, with a summary at the end.

- **The Apple TV app has a Sensors page.** Every sensor as a tile like in Apple's Home app, grouped by type, with live states straight from the server. A click switches lights, switches, sirens, locks and the garage; holding select opens a panel with brightness, volume or the alarm modes. New sensors appear on their own, removed ones disappear.

- **Events on the Apple TV line up with the web app.** Doorbell rings and sensor events now show in Recent Events and on the Events page with their own icons instead of going missing, there are new Doorbell and Sensors filters, and scrolling down reaches older days instead of stopping after yesterday.

- **CamView on the Apple TV keeps cameras unique.** Rotating a tile's camera or letting a wall fill itself could put the same camera on two tiles. That can't happen anymore, and saved layouts that already carry duplicates clean themselves up on open.

### Fixed

- **Doorbell rings and alarms stand out on the timeline.** A doorbell press, siren, security system or contact event without any visual detection used to render as a thin motion-style strip, invisible between regular motion marks. These now get the full event bar with icon and snapshot marker, like a person detection. Requires the camera-ui-nvr plugin update for such events to also pass the recordings confidence filter.

- **A doorbell press during a running motion event shows up immediately.** When someone walked up and rang, the motion event was already running and the ring stayed invisible until that event timed out, up to a minute later. The ring is now stamped into the running event right away, so the timeline and detections show the doorbell the moment it happens. Same for contact and other sensor triggers.

- **The update dot on Settings leads to the update.** With a pending server update, clicking Settings in the navbar used to land on the last visited settings page, usually Account. It now opens System directly, where the update button is.

- **A PiP source can be removed again.** Clearing the PiP source of a camera stream showed "Invalid input" and the settings refused to save; the only way out was picking another source. Clearing via the x or selecting none now validates and saves.

- **Detection sensors keep a history again.** Motion, object, face, license plate and audio sensors never recorded their triggers, so their history tab stayed empty no matter how often they fired; only virtual and plugin-state sensors had entries. Every detection sensor now logs when it triggered, when it cleared, and what it saw (person, a recognized name, a plate, an audio label).

- **A person staying in view is one event, not several.** Two things used to break this. Motion sensors that report on a timer, like many ONVIF cameras, made detection stop watching while someone was still in the picture. And a person standing still for a few seconds was treated like a parked car: the event lost its person label and picture, and empty follow-up events opened every half minute. Detection now keeps watching as long as it sees someone. Only vehicles, packages and resting animals count as parked; a person would have to stand frozen for ten minutes, which only a poster or statue manages.

- **Frame worker memory no longer climbs the longer the server runs.** The video scaler kept an internal buffer for every object size it ever cropped, so memory grew for as long as detections came in and only a restart freed it. It now reuses a small fixed set of buffers.

- **A wrongly learned parked spot no longer swallows new arrivals.** A misdetection could permanently teach the camera that something is parked at a spot, and an animal or person that later rested there was never reported. Only solidly detected objects count as parked now, and a spot whose object stays gone while the camera keeps looking is forgotten.

- **Event thumbnails show the person or car, not the empty scene.** The picture used to be the frame from the moment motion tripped, often before anything interesting was in view, so consecutive events all looked alike. The thumbnail now switches to the best shot of the detected object and is finalized when the event ends. Object thumbnails are also cropped tighter around the subject.

- **Event cards no longer get stuck on an outdated thumbnail.** With the app open while an event started, a card could keep the initial scene forever, sometimes with a face label over a picture that shows no face. Finished events now fetch their stored thumbnails once more.

## [2.1.1]

### Added

- **Push notifications are end-to-end encrypted.** Camera name, detection text and the snapshot are sealed on your server and only your phone can unlock them, not camera.ui cloud, not Google or Apple. Update the app, then press Resync in Settings, Notifications once per phone. Android notifications also get the Mute buttons the iPhone already had.

- **The timeline has an event filter.** The new filter button picks which event types show up, on the timeline and in its detections tab alike, and the choice sticks. In camview it also decides whether an opened camera shows only its own events or those of every camera in the view; with all cameras shown, clicking another camera's event jumps straight to it. Detection entries name their camera when more than one is listed.

### Fixed

- **The camview timeline drives one camera instead of all of them.** With a camera expanded, scrubbing and playback used to run every camera in the view at once, five and more hidden video sessions on a phone made scrubbing spin forever and end in a false "No recording". Expanded means: only that camera decodes, and the timeline shows its recordings and events; the event filter can bring the other cameras' events back into view.

- **Playback starts at the event, not behind it.** After picking an event the timeline already ran while the clip was still loading, and the video then skipped forward to catch up. The clock now starts with the first rendered frame.

- **Panning a zoomed camera no longer closes it.** Dragging with the left mouse button inside a zoomed, expanded camera counted as a click on release and shrank the view back into the grid.

- **Worker updates show what they are doing.** Pressing Update on the Workers page looked like nothing happened for a few seconds, and when the update failed, the reason hid in the status dot's tooltip. The button now spins immediately and a failure shows up as a message, also when the same attempt fails twice in a row.

- **A playback error no longer shows as "No recording".** When reading a recording actually fails, playback now retries quietly first and then says "Playback failed", instead of claiming a recording gap that isn't there. Requires the camera-ui-nvr plugin update.

- **Switching the detector for a camera really switches it.** Picking another plugin for Object, Motion or any other detection type left the previous one running. Only the plugin you picked feeds the camera now, and a detection plugin that is enabled but not picked stays out of the picture instead of analyzing frames for nothing.

- **Objects on wide cameras are detected again.** The picture was squeezed into the detector's square input, so on a dual lens camera at 8:3 a person turned into a sliver that no model recognized. The picture now keeps its proportions.

- **Slow detection hardware reports detections again.** On machines that only manage a detection every second or two, objects were confirmed too late or not at all, and a walking person outran the tracker entirely. Detection now adapts to the pace the hardware actually delivers: a person crossing the yard is reported after about two seconds instead of never.

- **Sensors reach a camera's detection right after start.** Cameras that are disabled or still offline made camera.ui wait for their frame worker on every single sensor a plugin registered. With a few cameras in that state, detection on the running ones only came alive a minute and a half after start.

- **Face recognition finds faces it used to miss.** The image section around a person was distorted before faces, classifiers and CLIP looked at it. Faces of standing people, squashed the most, went undetected entirely. The section now keeps its proportions.

- **Smart-camera detections get undistorted face and plate checks.** When a camera reports a detection without a picture position, the checks run on the whole picture, which was squeezed on wide cameras just like object detection used to be. Fixed the same way.

- **Parked cars no longer label every event.** Objects that camera.ui already knows are stationary could not open events, but still tagged each one with their label. A person walking past two parked cars created events labeled person and vehicle, and searching for vehicles surfaced them. Known-stationary objects now stay out of event labels entirely, their live bounding boxes remain visible.

## [2.1.0]

### Added

- **Workers update from the server.** A worker running an older version gets an update button on the Workers page, installs the server's version and restarts itself. Workers running inside the desktop app still update with that app, and workers older than this release need one manual update first.

- **The Sensors page hides camera sensors by default.** Cameras that bring their own sensors, motion, battery, PTZ and the like, used to bury the sensors you actually manage. The new settings button next to the search field brings them back into the list.

- **Incompatible plugins are stopped with a clear message instead of failing.** A plugin built for a different camera.ui plugin API no longer starts into cryptic errors: its card now says whether the plugin or camera.ui needs the update, and you get a notification. Installing a version that can't run on your server is refused with the reason, and the store marks plugins that need a newer camera.ui.

### Changed

- **The phone apps use your local network at home.** They went through the internet even while the phone was on the same WiFi as the server, which made live streams slower to start and added lag. The local connection works on its own now.

- **Updating a Python plugin keeps its packages.** Plugins like ONNX or CoreML re-downloaded their whole Python environment on every update, a few hundred MB each time. The environment carries over now and only packages that actually changed are installed. Uninstalling a plugin still removes everything, environment included.

- **The old sensor compatibility paths are gone.** 2.0.23 kept the pre-rework sensor API alive for one release so outdated plugins and the old Home Assistant integration kept partly working. That window is over: update your plugins and the Home Assistant integration if you haven't yet.

- **The plugin tab in the camera drawer stopped jumping around.** While something loaded, whole blocks were swapped for a spinner and the chips greyed out; now the section that is loading shows a small spinner next to its title and the chips stay usable. Sections without settings are gone instead of saying "No configuration available", the category row keeps its order with a Camera entry that is simply inactive for cameras without a camera plugin, and the plugin that is actually in use is marked right away instead of a moment later.

### Fixed

- **Python plugins start on Windows.** Every one of them hung at "Initializing process" for two minutes and was then killed. Node plugins made it, but needed twenty seconds instead of two.

- **A plugin that can't reach camera.ui says so.** It used to sit there with an empty log until the timeout ended it.

- **Dragging cameras on a PC with a touch screen behaves like a normal drag now.** The card showed the not-allowed cursor, then hung on the pointer after releasing the mouse and only dropped on a second click, which also opened that camera. Dragging cameras into a CamView had the same problem.

- **The worker decoder can be set back to "Same as server".** Saving it failed with "Validation failed", and the previous choice would have stayed in place even if it had saved.

- **No more timeout warning after changing frames per second or the decoder.** Both settings restart the frame worker, and the log complained 30 seconds later that the worker had not accepted them. It had, through the restart.

- **The camera drawer only shows the sensors of the plugin you picked.** Under Detection, Core and Accessories the sensor list held every sensor of that type on the camera, so a Reolink camera with CoreML enabled showed both plugins' object sensors no matter which plugin was selected, and the settings below could belong to the other plugin.

- **Virtual sensors assigned to a camera show up in its drawer.** A virtual sensor assigned on the Sensors page stayed invisible under Accessories, because that list was built from the camera's plugins and a virtual sensor has none.

- **Object assist no longer sticks to a detector that doesn't need it.** Assist adds labels to a camera or plugin that detects objects without video frames. Switching the object detector to one that works on frames left the old assist plugin assigned, invisible in the drawer and silently active again after switching back.

## [2.0.24]

### Changed

- **Sensors moved from the bottom bar to the menu.** On the phone, the Sensors page now sits at the top of the menu instead of taking a slot in the bottom bar.

### Fixed

- **Plugin settings in the camera drawer no longer get stuck on "No configuration available".** Switching between plugins, sensor types or sensors while a settings request was still running could permanently swallow the request for the new selection, the panel then stayed empty even though the plugin answered.

- **Toggling a plugin off and on for a camera no longer breaks or resets its settings.** The toggle deleted the plugin's stored per-camera settings and could leave that plugin's settings panel permanently empty until the plugin was restarted. Settings now survive the toggle, values included.

- **Clearing a plugin or sensor setting returns it to its default.** A cleared value used to become undefined until the next restart; motion detectors reading such a value then failed on every frame and flooded the log with "Motion detection error". Cleared values now fall back to their default everywhere.

- **Camera-bound sensors find their camera again.** Toggling a plugin off for a camera dropped its sensors' camera assignment for good: they showed "Not assigned to a camera" on the Sensors page and their settings vanished from the camera drawer. The assignment is restored when the plugin registers the sensor again, so existing installs heal on the next restart.

## [2.0.23]

**This release rebuilds the sensor system. A few things need your attention after updating:**

- **Update your plugins.** Plugins built against the old sensor system can't provide sensors anymore; their sensors stay unavailable until the plugin is updated, and the log tells you which plugin is affected. Updates for all official plugins are available.
- **Automations that use sensors were disabled** and are marked on the Automations page. Open each one, pick the sensor again and re-enable it.
- **Sensor cascade triggers** in the camera detection settings and **sensor shortcuts** on camera views need to be set up again.
- **Home Assistant users:** update the camera.ui integration so sensors show up correctly. Over MQTT, sensors re-appear as their own devices with new entity ids, so Home Assistant automations pointing at them need to be re-pointed.

Virtual sensors carry over automatically.

**A native Apple TV app is coming.** It is in review at Apple right now. As soon as it passes, the TestFlight beta starts, the links land in #apple-tv on Discord.

### Added

- **Play on TV.** A cast button on the camera player lists the Apple TVs running the camera.ui TV app, one tap opens that camera there, live or at the current playback position. Works from any server the TV has been signed into, even if the TV currently shows another one. Admin accounts only.

- **Notifications show their event image.** The notification list gets a small preview per entry, and opening one shows the picture above the text, so you can tell at a glance whether it's worth a look. Tapping the picture or the text jumps straight to the event, same as the Go to message button. Images now stay available for as long as the notification is in the list.

- **Cameras on a worker can use their own GPU for decoding.** A second decoder selection in the camera's frame worker settings applies while the camera decodes on its assigned worker, while the first one keeps applying on the server, for example when the worker is offline and decoding falls back. On Same as server the worker uses the server's choice, as before.

- **Sensors are independent of cameras now.** The new Sensors page lists every sensor, whether it comes from a plugin or was created there as a virtual sensor. A sensor can be assigned to any number of cameras, renamed, and an Expose toggle per sensor decides what MQTT, HomeKit and Home Assistant get to see. Sensors keep their identity across restarts and plugin updates, so exports, automations and history stay stable from here on.

### Fixed

- **Restart and similar buttons work behind Home Assistant and other proxies.** Pressing Restart through the Home Assistant panel failed with "Unsupported Media Type" because some proxies tag empty requests with a content type the server rejected. The server now accepts them.

- **The Home Assistant integration survives reloads without a camera.ui restart.** With camera.ui in Docker, the network announcement also carried Docker's internal bridge addresses. Home Assistant could store one of those, and the next reload of the integration or restart of Home Assistant then failed to connect until camera.ui was restarted. Announcements now only carry real network addresses.

- **Dragging cameras with a mouse works on touch screen PCs.** On a computer with both a touch screen and a mouse, reordering cameras on the home page and building a CamView grid only worked by touch, the mouse could not grab the cards. Mouse and touch now both work on such devices.

- **Connecting a server whose account uses two-factor authentication works again.** The code step when adding such a server, or when finishing a pending 2FA challenge later, always failed even with the right code.

- **Plugin and sensor settings no longer come up empty while a plugin is starting.** Opening a camera's plugin settings right after enabling a sensor could show "No configuration available" because the plugin was still loading its models and missed the request. The panel now retries for a bit and fills in once the plugin answers.

- **A plugin that hangs while starting can't wedge itself in anymore.** A plugin stuck at "Initializing process" now gets killed after two minutes with a clear error instead of sitting in that state forever. On Windows, stopping a plugin now also ends its whole process tree; a hidden leftover process used to keep files locked and made plugin updates fail with "EPERM: operation not permitted".

- **Number fields accept decimals on the phone.** Editing a value like 0.3 in plugin or sensor settings was impossible on mobile, the keyboard came up without a decimal separator and typing one was ignored. Number fields also show step arrows now, so stepped values can be set by tapping.

- **The iOS app no longer crashes after muting from a notification.** Using Mute 1 hour or Mute 8 hours on a push notification, or looking at one right after, could kill the app.

## [2.0.22]

### Added

- **Pick which GPU decodes each camera.** A new decoder option in the camera's frame worker settings chooses the hardware (CUDA, VAAPI, Quick Sync, ...) and the exact device, so machines with more than one GPU can split duties, for example decoding on the integrated GPU while the NVIDIA card runs detection. Auto keeps today's behavior, and a selection that doesn't work on that machine falls back to it. The nvidia Docker image now ships the Intel/AMD video drivers, so both GPUs work in one container.

- **H.265 cameras now play on devices that can't decode H.265.** Live view and playback switch to the next stream the device can play instead of loading forever or showing "No recording" although recordings exist. A small icon on the player tells you when you are watching a lower quality stream because of this, and if no stream is playable at all you get a clear message.

- **The app reopens your last server.** Starting the iOS or Android app connects straight to the server you used last instead of stopping at the server list. Switch server in the menu still brings the list back, and a tapped notification for another server always wins.

- **Settings open as a list on the phone.** Tapping Settings in the menu now slides to a list of all settings sections, just like the menu itself, and each section slides in from there. The back button top left returns to the list; the sidebar overlay on small screens is gone.

- **Pick your start page.** A new option under Appearance chooses which page opens after login and when visiting the address directly, for example CamView or Recordings instead of Home. Everyone picks from the pages their role can access, per device.

- **Webhook automations are easier to call.** The webhook trigger now also accepts its secret as a plain X-Webhook-Secret header, so tools that can't compute an HMAC signature can fire automations too. Signed requests keep working as before.

- **Workers can be renamed and show their version.** A pencil button on the Workers page gives a worker a friendlier name without touching its config file. A new version column shows each worker's version; on an outdated worker it shows both the worker's and the server's version so you see what to update to. In the desktop app, worker mode now also asks for a name during setup.

- **Read-only fields have a copy button.** Values you can't edit, like generated addresses or tokens in plugin and connection forms, can now be copied with one tap instead of selecting the text by hand.

### Fixed

- **Plugins on a worker get camera streams again.** HomeKit on a worker answered with "no response" and HKSV only showed snapshots.

- **Update indicators disappear without a page reload.** The update dot in the navbar stayed on after installing the plugin or server update, and the System page kept offering an update the server already had. Both now clear on their own.

- **Toggling a camera off and on in a plugin's camera list keeps its sensors working.** Turning a camera off there released its sensors, but turning it back on didn't bring them back, so motion, object and the rest stayed off until you re-enabled each one in the camera settings. Toggling on now activates the plugin's sensors again, except ones already owned by another plugin.

- **Object assist works on its own.** On cameras that detect by themselves it used to run only when face or plate recognition was assigned. Now it always gives those detections real bounding boxes, so zones apply properly and events show boxes, with or without recognition on top.

## [2.0.21]

**The Android app is in review at Google.** As soon as it passes, the closed beta starts. More on that on Discord once the review is through.

### Added

- **The Android app has picture-in-picture.** The PiP button shrinks the live stream into a small floating window that stays on top while you use other apps. On the single camera view the stream also pops out on its own when you swipe home, as long as it is the only one playing.

- **A Permissions page in the settings.** It shows whether this device lets camera.ui use the microphone, location and notifications, asks for missing ones and jumps into the system settings when something is blocked. The notification settings point there when notifications are turned off at the system level.

### Fixed

- **The Android app connects reliably.** It could search for the server forever, both on the server picker and at login, while iOS connected fine. One dead address could cancel the whole search and take the reachable ones down with it; every address now gets its chance, so picking a server and logging in settle in a second or two.

- **Two-way audio works in the Android app.** Pressing the talk button always came back with permission denied, even with the microphone allowed in the app settings.

- **Push notifications arrive on new Android phones.** The app never asked Android for permission to show them, so on Android 13 and newer nothing was delivered until you enabled it by hand in the system settings. Enabling push for a device now asks first.

- **Accounts with the user role load snapshots and recordings again.** Camera images stopped refreshing and recordings, events and playback failed for members without admin rights. Sensor switches they cannot use now show as read-only instead of doing nothing.

- **A loading stream no longer shows a gray play button on Android.** The picture stays black until the first frame arrives.

## [2.0.20]

### Added

- **Face and plate recognition now works on cameras that detect by themselves.** Cameras like Reolink report that they saw a person, but not where in the picture, so the recognition had to search the whole scene and rarely found anything. Pick a second detection plugin as object assist under Object in the camera's plugins, it finds the person or car first and the recognition gets a proper close-up.

- **Audio detection has a confidence threshold.** Sounds the detector is unsure about no longer count, so false gunshot and glass break alarms get rarer. It sits above the volume threshold under Audio in the camera's detection settings and starts at 0.7.

- **Automations can turn notifications on and off.** A new "Notifications On/Off" action mutes or unmutes push for everyone or a single user, so any automation can pause the pings when you don't want them and turn them back on later. Critical alerts still come through, and muted notifications still show up in the in-app history.

### Fixed

- **The close button on a recording closes it on the first click.** Pressing X moved the dialog away instead, sometimes three times in a row before it gave in. Dragging a dialog by its header still works.

- **The page behind a dialog no longer jumps when it closes.** Closing a recording scrolled the list and the header out of place for a moment.

- **Expanding a camera in CamView no longer restarts the recording.** It jumped back and began a fresh playback every time, and after the first expand the small cards stopped playing altogether until expanded again. Playback now follows the card and keeps running, the way live already did.

- **A long readme no longer stretches the plugin page.** Readme and changelog keep a readable height and scroll on their own, and a button in their corner opens them to full height.

- **Clicking a detection jumps to it and plays.** Nothing happened before, so you had to scroll the timeline until you found the spot yourself. Dragging the list to scroll still works.

- **Capture snapshot works during playback.** The button did nothing while a recording was playing and only worked on the live picture. The file is named after the moment on screen, not the time you clicked.

- **A parked object no longer starts producing events again after a while.** It went quiet, then hours later the same picture came back as a new event, over and over. It also settles faster now, usually after the first event. A car that only stops briefly still counts as an event.

- **Your own domain is no longer dropped for a temporary tunnel it can't get back from.** The address was checked once at startup, before the server was ready to answer, so it looked unreachable and camera.ui switched to a Cloudflare tunnel until the next restart, even though Test connection said the address was fine. It now checks after the server is up and switches back on its own once your domain answers.

- **The app no longer briefly reconnects when you return to it.** On phones, opening the app after it sat in the background could show it reconnecting and reload everything, a moment after it had already come back on its own. It now recognizes the connection is still alive and keeps it running.

- **Faster recovery after the server restarts.** A server restart or short outage left the app retrying for several seconds before it reconnected. It now looks for the server again right away, so live, playback and the timeline come back in a second or two.

## [2.0.19]

### Fixed

- **Detections from cameras with built-in smart detection show a picture again.** On cameras that detect people themselves with a face or classifier plugin assigned, the event kept the image taken at the start of the motion, usually before anyone was in frame, and the detection itself had none at all. A new image is now taken the moment the camera reports the person.

- **Faces from those cameras appear on the Faces page.** The recording was tagged as containing a face, but the person never showed up under unknown faces.

- **Event images are no longer capped by the snapshot source.** Picking a low-resolution stream as a camera's snapshot source also shrank every event image. Event images now come from the camera's own picture where it offers one, the dashboard and auto-refresh keep using the source you picked.

- **A failed start says what went wrong.** The desktop app showed only "camera.ui keeps exiting" after five attempts. It now names the actual error, and a problem that restarting cannot fix (like a damaged database) is reported right away instead of after five tries.

- **The recording timeline follows every time you pick.** Choosing a time in the date picker worked once. Every jump after that moved the playback but left the timeline sitting where it was, so it looked like nothing happened.

- **A failed backup restore tells you why.** The reason vanished with a short toast and was never written to the log, so a restore that dropped you back to the setup screen left nothing to go on. The message now stays on screen and lands in the log.

## [2.0.18]

### Fixed

- **The same stationary object no longer shows up as a new event every few minutes.** Short motion events restarted the stationary detection each time, so a parked car or other unmoved object kept producing identical-looking events. It now settles across events and goes quiet after the first one or two.

- **Removing a camera source now asks for confirmation.** The remove button sits right next to the expand arrow in the source list, a stray tap could silently drop a source and the next save made that permanent.

- **HomeKit live streams failed.** The negotiated stream bitrate clashed with the encoder's default and the stream ended right after starting. Stopping a stream also logged a misleading pipeline error, shutdowns are quiet now.

- **"cameraui logs" works from any user account.** On bare-metal installs the service runs as its own user, but commands like logs, status and update-server looked in the calling user's home and failed with "Log file does not exist". They now use the location recorded at install time, -H still overrides.

## [2.0.17]

### Fixed

- **Parked vehicles stay quiet when something passes in front of them.** Someone walking past a parked car could fire a vehicle event and a burst of unreadable plate readings for a car that never moved. The detection now tells a blocked view apart from the car actually driving off, and a car that re-parks in a new spot goes quiet there too.

- **Detection snapshots respect your thresholds.** Face, plate and classifier readings below the configured confidence or plate length settings no longer produce image crops, they were created and thrown away on every frame before.

- **Some actions in the mobile app failed with a Capacitor error.** When connected through a remote domain, actions like switching a camera's plugins showed "The operation couldn't be completed" and did not apply. Affected every request the app sent without a body.

- **Camera shortcuts no longer disappear after jumping between cameras.** Opening a camera through a shortcut while the recording timeline was active could leave that camera's own shortcuts invisible until a new one was added. Data loaded right after such a jump could silently fail to arrive at all.

## [2.0.16]

### Added

- **camera.ui comes to Home Assistant.** Run it as a Home Assistant add-on and add the companion integration to bring your cameras onto your dashboards with live camera and PTZ cards, and open the full interface right in the sidebar.

- **Serve the interface over plain HTTP for reverse proxies.** Setups behind Nginx, Caddy or Traefik that already handle HTTPS can now reach camera.ui over an optional HTTP port, instead of dealing with its self-signed certificate.

- **Your cameras' sensors and detections are now available to other tools.** Every camera's sensors (contact, lock, light, alarm, and more) can be read and controlled over the API and MQTT, and the live event stream reports the objects, faces and license plates it recognizes. Home Assistant and similar integrations can mirror your cameras and use them in automations.

- **Building automations got much easier.** Every input in the automation editor now suggests what the connected trigger really produces: variables with readable names, one-click values like Locked/Unlocked for a lock or true/false for a switch, PTZ presets from the camera's real preset list, recently seen MQTT topics and known face names. Saving warns about problems directly on the affected nodes, like a missing trigger or a mistyped variable.

- **Automation runs are visible now.** The flow card shows whether the last run succeeded, and a history dialog lists recent runs with the path through the flow: which branch a switch took, how long each step ran, and any warnings. The test run replays the last real trigger event instead of running with empty values.

- **Recording is now a camera setting.** Enable or disable recording, the recording mode, pre-buffer and recorded streams moved from the NVR plugin's settings into the camera settings, with their own Recording section in the camera drawer. They can be changed even while no NVR plugin is installed, and existing values are carried over automatically.

- **Automations can control more camera settings.** The camera control action now also covers recording on/off and mode, PTZ autotracking, face and plate recognition thresholds, stationary-object suppression and HQ snapshots.

- **Bulk-select unknown face images.** The Faces page has a select mode now: pick any number of unknown face images across groups and assign them to a person, remove them from their group or discard them in one go.

- **Tune face and license plate recognition per camera.** The camera's detection settings now let you set a minimum face confidence, a minimum plate reading confidence and a minimum plate length, so you decide how strict recognition is for each camera.

### Fixed

- **camera.ui starts up quickly again.** With Go-based plugins installed (such as the NVR), the server could hang for minutes while starting.

- **Camera streaming sessions release their resources reliably.** When a HomeKit stream or recording ended, failed to start or was stopped twice at once, native video resources could stay behind and slowly drive up CPU and memory on long-running installations. Every shutdown path now waits for the same cleanup, and a failed start releases everything it opened. Thanks @JxnLexn!

- **Cameras with a broken snapshot endpoint show a picture again.** Some cameras return corrupted images on their snapshot URL. Snapshots now fall back to a frame from the video stream instead of showing nothing.

- **Downloading a plugin/camera log from the mobile app works now.** It failed with "Missing parent directory" because the plugin name's slash ended up in the file name. Slashes and other invalid characters are now replaced for every download.

- **The "Show hidden" button no longer disappears.** After hiding some discovered cameras and adopting all the rest, the button vanished and the hidden entries were unreachable. It now stays visible whenever hidden cameras exist.

- **Discovered cameras from different plugins can no longer hide each other.** When two plugins reported a device under the same internal id, only one of them showed up under Discovered, and adopting it could go through the wrong plugin. Discovery entries are now tracked per plugin.

- **Two cameras can no longer end up with the same name.** Adopting discovered cameras that report identical names (common with ONVIF) or renaming a camera to an existing name created duplicates, which broke streams and blocked adding the cameras to Camview. Adopted cameras now get a free name suggested ("Camera 2"), and saving a taken name is rejected with a clear message. Names that only differ in casing or spaces count as taken too.

- **Plugins on two different Python versions no longer wipe each other during install.** When plugins needed both supported Python versions, installing the newer one could delete the older one mid-install, so plugins failed on first start until the next restart. Cleanup now only removes outdated builds of the same version.

- **Slow first-time plugin setup on a worker no longer gets cut off.** Assigning a heavy plugin to a worker could hit the 5 minute limit while Python and dependencies were still downloading, and the master pulled the plugin back to run locally. The master now keeps waiting while the worker reports installation progress, up to 10 minutes.

- **Python plugins start on paired workers now.** Hosting a Python plugin like CoreML on a remote worker failed during provisioning ("No module named virtualenv", then "Cannot read properties of undefined") until the master gave up and ran it locally. The worker now sets up the same Python base environment as the master before starting the plugin, and skips a check that only applies on the master.

- **Notifications from cameras with built-in smart detection carry an image again.** On cameras whose person/vehicle detection comes from the camera itself (like Reolink) without an AI plugin assigned, detection pushes arrived without a picture and only at the end of the detection. The snapshot now attaches to the detection as soon as it arrives, so the push fires promptly with the image.

- **Connecting your own Cloudflare domain works reliably again.** Setting up remote access with a Cloudflare account often failed right away with "Login failed: cloudflared exited with code null" and the browser login never opened: the server restarted its tunnel processes mid-setup and killed the login. The login window is now left alone until it finishes.

- **Automation flows with several triggers or merged branches run now.** Wiring two triggers to the same action, or joining the two sides of an If/Else back together, silently never ran the rest of the flow.

- **PTZ and other complex sensor values are usable in automations.** Values like the PTZ position arrived as one unmatchable JSON blob; their parts are now separate variables (like sensor.value.pan), and pickers no longer offer write-only commands as trigger properties.

- **Sensor automations survive plugin restarts.** After a plugin restarted, flows triggered by its sensors never fired again until they were re-saved.

- **Automation schedules follow real cron rules.** Ranges with steps like 8-18/2 fired at the wrong times, day-of-month steps were shifted and Sunday as 7 was rejected. Schedules now run on a proper cron engine.

- **Editing automations on the phone saves again.** Changing a node's settings in the mobile editor never showed the save button, so the changes were lost when leaving the page.

- **License plate readings settle on one plate instead of a wall of guesses.** A car passing the camera used to produce dozens of conflicting plate strings, and the event kept several of them ("C2443", "3J77", "5544" for the same car). Readings of the same plate are now grouped and the one seen most consistently across frames wins, unreadable and too-short readings are dropped, and the number of plate crops kept per event is capped so long clips no longer pile up memory.

- **A camera's own plugin can be selected as detection provider again after unchecking it.** Removing a camera plugin (like Reolink) from a detection type made it disappear from the provider list for good, only the AI plugin remained. The plugin now stays selectable for every sensor type the camera actually supports.

- **Restoring a large backup works now.** Uploading a backup over 100 MB failed with "request file too large". The size limit is gone and the upload is streamed to disk instead of being held in memory. Restoring from the setup wizard on a fresh installation could also lose part of the settings while the server was still starting up in the background; restoring now asks you to wait until startup is finished.

- **Several smaller automation fixes.** The repeat counter variable was stuck at 0, results after parallel repeats never reached later nodes, HTTP action headers could not be set at all, the first location report after a server restart could swallow an enter/leave event, events with several detection types matched no switch case, and typos in template variables now log a warning instead of silently becoming empty.

## [2.0.15]

### Added

- **API tokens for external integrations.** Create long-lived tokens under Settings > Account for tools like Home Assistant, instead of pasting your session token. Tokens work for the REST API and live updates, show when they were last used, and can be revoked at any time.

- **Set a custom aspect ratio for a camera.** The aspect ratio field opens a dialog where you pick a preset or type any width:height (like 21:9 or 3:2), with a live preview of the camera framed at that ratio so you see exactly what fits before saving.

### Fixed

- **ONVIF cameras stream and snapshot reliably again, in the right quality.** Discovered ONVIF sources got malformed addresses, with two visible symptoms: cameras that offered their high-resolution stream over ONVIF (like the 2K main stream of Vatilon cameras) fell back to a low-resolution default, and Reolink cameras rejected streaming and snapshots with authentication errors ("streams: 401", "wrong user/pass"). New discoveries produce clean addresses, and already saved sources are repaired on the fly, without re-adding the camera.

- **Changing camera settings while its frame worker is busy no longer logs an unhandled error.** Pushing a new name, zones or detection settings to an unresponsive frame worker timed out with "unhandledRejection: RPC call ... timed out after 30000ms". It now logs a short warning instead; the settings still apply on the next worker start.

- **The default settings page is respected everywhere.** Opening Settings from the mobile menu always landed on Account instead of the page chosen under Appearance. Only the sidebar honored the choice; now every path into Settings does.

- **The navigation sidebar no longer gets out of sync after logging out and back in.** If the sidebar was open before logging out, the page content stayed shifted aside after logging back in while the sidebar itself rendered collapsed, and the toggle button stopped working. Same fix for the settings sub-menu.

- **"Open at login" in the desktop app no longer shows as turned off on Windows.** The setting kept working, but its checkmark disappeared whenever the menu refreshed, for example after restarting the server from within the app. The checkbox now reflects the real state.

- **Adding a source with the snapshot role works now.** Saving failed with "Snapshot source can not be used with hotMode/preload" even though those switches are not shown for snapshot sources. Snapshot sources now ignore these options instead of rejecting the save.

- **Renaming a camera no longer breaks its settings panel.** After saving a new name, the panel kept looking for the old one: the Plugins tab showed "Camera not exists" and further changes failed until the panel was reopened. It now follows the new name right away.

- **Python plugins shut down cleanly again.** Stopping the server could log an error ("dictionary changed size during iteration") while a Python plugin closed its storage, which could stall shutdown until it timed out. Its storages now close from a stable snapshot.

- **A "camera offline" marker on the timeline no longer keeps growing after the camera is back.** It stretched toward the current time for up to a minute once a camera recovered, then snapped to its real, much shorter length. It now settles at the moment the camera came back right away.

- **System event markers on the timeline have rounded ends.** They now match the recording and event bars instead of having square corners.

## [2.0.14]

### Fixed

- **Exporting recordings works over remote access again.** When camera.ui was opened through the cloud while the server ran on its own domain, the browser blocked the export download.

- **A Docker worker starts without listing its capabilities.** A worker started without `CAMERA_UI_WORKER_CAPABILITIES` refused to boot ("no capabilities configured"). It now offers everything by default; the master still assigns only what you give it. Set the variable to restrict a worker to a single job.

- **Connecting to ONVIF cameras that use non-standard service paths works now.** Hikvision, TP-Link Tapo and others put their media service at a different address than most cameras, and the connection failed with "wrong response 404". Their reported stream address is also corrected to the address the camera was reached on, so cameras behind a port forward or reporting a stale internal IP connect too.

- **Installing or updating the desktop app on Windows no longer gets stuck asking to close camera.ui.** Reinstalling or updating over an existing install could halt with a repeated "camera.ui can't be closed" prompt even when the app wasn't running. It installs cleanly now, and if the app really is open it asks you to close it once instead of looping. The fix lives in the installer itself, so it takes effect once this version is installed: updating to it from an older build can still show the prompt one last time (click Cancel to let it finish, or uninstall and install fresh).

- **Uninstalling the desktop app on Windows no longer silently deletes your data.** The uninstaller now asks whether settings and recordings should be removed too. Updates never touch them.

## [2.0.13]

### Fixed

- **Fresh installs no longer fail with an npm error.** Installing the server or a plugin's dependencies aborted with "EALLOWSCRIPTS" on current npm versions, visible as a restart loop on new Docker setups. Existing installations were not affected. The packages allowed to run install scripts are now declared explicitly instead of being approved wholesale.

## [2.0.12]

### Added

- **Select multiple cameras at once on the home screen.** A new select button (bottom right) puts the camera grid into selection mode: tapping a card selects it (marked with a round check badge in its corner), and the action buttons let you disable/enable, snooze/resume detections, turn NVR recording on/off, or remove all selected cameras in one go. Removal asks for confirmation first, and the recording button appears once the NVR plugin is set up. The per-card buttons and drag-and-drop pause while selecting, and the buttons flip direction automatically (e.g. "Enable" when every selected camera is disabled).

- **Parked cars no longer trigger on every event.** Objects that stay put, like a car parked in the driveway, keep their identity across detection events and are suppressed as long as they don't move: they no longer re-trigger object detection every time something else causes an event. Identity attributes (faces, license plates, classifiers) are captured in full during the first event and then pause as well, so a stationary object stops producing new snapshots and inference load entirely. The moment the object actually moves, everything kicks back in immediately, and a new object showing up in the same spot is detected as usual. Enabled by default, can be turned off per camera under Detection settings ("Ignore stationary objects").

- **New cameras start with the NVR plugin active.** When the NVR plugin is installed, a newly added camera (manual or discovered) gets it enabled right away instead of requiring a manual activation in the camera drawer.

- **Exports with a single video download as a plain MP4.** The ZIP wrapper is only used when the export contains more than one file, and the format badge in the export dialog shows what you'll get.

- **Setting up a second machine as a worker got easier.** Worker mode can now be enabled via the `CAMERA_UI_WORKER=true` environment variable instead of the `--worker` flag, which makes a Docker worker a pure compose setup (see `docker-compose.worker.yml` in the docker repo). `cameraui install --worker` now also keeps worker mode across reboots; previously the installed service silently started as a normal server.

- **The desktop app can run as a worker.** New option in the mode picker: enter the master's address and a pairing code (generated on the master in the Workers view) and the machine joins as a worker. It runs no UI of its own, a small status window shows the connection, and together with "Close to tray" and "Open at login" an old laptop becomes a headless worker.

- **The desktop app can live in the tray.** Two new options in the tray menu: "Close to tray" keeps camera.ui (and a local server) running in the background when you close the window, and "Open at login" starts the app automatically with your system, minimized to the tray. Handy when the desktop app acts as your server and you only connect from other devices. On Windows a left-click on the tray icon brings the window back.

### Fixed

- **Settings added in updates now reach existing installations automatically.** Fields introduced by newer versions stayed empty on records created earlier, visible as blank inputs in the camera settings (e.g. tracking speed, motion prediction and pan rate calibration under PTZ autotracking). On every start the server now fills missing fields with their defaults across cameras, users, instances, automations, virtual sensors, shares, notification settings and the MQTT/remote-access/server settings; existing values are never changed. The camera validation also learned the sensor types added over time (CLIP, lock, temperature, humidity, occupancy, smoke, leak, garage door), which it previously rejected as unknown.

- **PTZ autotracking has been overhauled.** Cameras that support ONVIF displacement moves (relative FOV moves or absolute positioning, requires the updated ONVIF plugin) are now driven by exact distances instead of timed velocity pulses: one straight move to the target instead of a staircase of corrections. The camera keeps up with a person walking close by (it re-aims faster and predicts where they'll be after each move), re-finds a briefly lost target instead of waiting for the return-home timeout, approaches a person standing still off-center, keeps turning toward someone half out of frame, and stops pushing an axis that sits at its mechanical limit. Manual PTZ control always wins: any movement not commanded by the autotracker (joystick, vendor app) suspends it for 45 seconds. All decisions are visible in the trace log.

- **PTZ movements no longer flood motion and object detections.** While the camera repositions (an autotracking pulse, the PTZ controls or the vendor app), the tracker silently keeps following its target, but detections no longer reach sensors, events or notifications: previously every pan shifted all bounding boxes at once and fired motion and object triggers like crazy. The motion detector now keeps learning the scene during the move (instead of comparing against the pre-move image afterwards), remembered stationary objects reset cleanly since their position is no longer valid, and the quiet period after a movement also applies to movements not initiated by camera.ui.

- **Bounding boxes in the live view stay accurate.** Object boxes now keep updating while a PTZ camera moves instead of vanishing for the whole pan. Face and license-plate boxes no longer freeze on screen: they clear when the camera starts moving and expire after a couple of seconds once nothing is detected anymore.

- **System events on the timeline no longer draw into each other.** Events close together (camera offline, plugin restarted) rendered as overlapping thin lines when zoomed out, looking like a glitch. They now collapse into one marker showing the most severe message plus a "+N" count, and separate again when zooming in.

- **Timeline playback no longer loops at recording gaps.** Playing across a spot where the camera stopped recording bounced the playhead a few seconds back and replayed them forever, with "No Recording" flashing every two seconds. The playhead now keeps ticking through the gap with the overlay shown and playback picks up on its own once recordings resume. Short gaps that the player bridges internally no longer leave the overlay stuck on top of running video.

- **Recording exports work again when the UI runs over HTTPS in the browser.** The download never started and the export dialog kept spinning forever.

- **ONVIF camera discovery now finds cameras on Windows and multi-network machines.** The search probed only one network interface (often a VPN or virtual adapter) and the Windows firewall swallowed the answers. Every network is now scanned directly, which also works through the firewall without extra rules. Cameras that report their address twice (IPv4 and IPv6) no longer get dropped from the results.

- **Camera snapshots refresh without flashing.** Auto-refreshed snapshots swapped in before the browser had decoded the new image, so every refresh flashed briefly. With several cameras the whole dashboard blinked at once. New images are now decoded in the background and swapped in seamlessly.

- **A snapshot source no longer drags the camera status down to "partial".** Snapshot sources never stream, but they were counted as idle in the connection status.

- **Empty sensor categories are hidden in the camera drawer.** Sensor types a plugin offers in general but not for this specific camera (e.g. face on a camera without face detection) no longer show up as empty categories under Plugins.

- **Classifier plugins now contribute their results to events.** Classifier detections computed on object crops in the standard detection loop were collected but silently dropped before reaching their sensor and the running event; only externally reported classifier results ever made it through. They now appear as detections, event types and thumbnails just like face and license-plate results. An error from a classifier plugin during inference could previously also crash the camera's detection worker; it is now handled and logged like errors from the other detectors.

- **Disabled cameras no longer keep their streams warm.** Sources with "always active" (hot mode) were still preloaded by go2rtc while their camera was disabled: the boot-time config sync wrote the preload entry regardless of the disabled state, and go2rtc happily connected to the camera on its own startup. Disabled cameras are now excluded from the generated preload config, any leftover preload is stopped on server start, and toggling a camera on/off updates the go2rtc config immediately so a go2rtc restart can't bring the stream back.

- **Desktop app updates on Windows no longer stop at "camera.ui cannot be closed".** When shutting down took too long, helper processes (go2rtc, ffmpeg, the tunnel client) could be left running: invisible in a quick Task Manager check, but enough for the installer to refuse to continue since they run from the installation directory. The server now reaps its helper processes on every exit path, and the desktop app additionally sweeps any leftovers before the installer starts.

- **Plugin updates no longer ask for a restart they don't need.** Since a plugin restarts itself as part of an update, the "restart to apply" hints were stale: the install log, the update dialog's restart button and the restart indicator on the plugin card all claimed a restart was still required. The log now finishes with the plugin already running the new version, the dialog simply closes, and the indicator only appears when a restart is genuinely needed.

## [2.0.11]

### Added

- **New "MQTT doorbell" blueprint in the automation store.** Rings a doorbell sensor whenever a matching MQTT message arrives — for example from a Shelly relay, a Tasmota device or a Zigbee2MQTT button. Combined with a virtual doorbell sensor, this turns any MQTT-capable button into a doorbell, including in HomeKit. The blueprint matches a value inside the JSON payload, so on/off devices ring exactly once per press.

- **Blueprints can now ask for text values during import.** The blueprint import wizard supports free-text inputs (with sensible defaults prefilled), so a blueprint like MQTT doorbell can ask for the MQTT topic and the field to match right in the import dialog — no editing the flow afterwards.

- **Instances now work with 2FA-protected accounts.** Adding or switching to a remote instance whose account has two-factor authentication enabled prompts for the 6-digit code (backup codes work too). A wrong code simply re-prompts, and an instance whose challenge wasn't completed yet is clearly marked in the instances list with a "2FA" badge and an "Enter code" button to finish it whenever you like.

- **Beta versions for plugins are now opt-in.** The plugins page has a "Beta versions" toggle in its settings menu (next to the search bar). When enabled, pre-release versions show up in the plugin version picker and beta releases are offered as available updates; when disabled (the default), only stable versions are listed — previously, pre-releases always appeared in the version picker.

- **Camera cards show the snapshot age.** Every camera card on the dashboard has a small live-ticking badge in Apple-Home style (now → 45s → 3min → 2h → 1d) telling how long ago the displayed snapshot was actually fetched from the camera. The server reports the true age of its cached snapshots, so the badge stays accurate across page reloads.

### Fixed

- **Detections reported by smart cameras trigger reliably.** Detection reports coming from the camera's own intelligence (smart-camera plugins) could get lost in two ways: reports without bounding boxes fell through the zone filter, and presence reports without motion tracking were misjudged as "stationary" and suppressed. Both now count as real activity, so sensors driven by camera-side detection fire as expected.

- **Less error noise while shutting down.** Sensor updates arriving during server shutdown no longer race the already-stopping detection pipeline, which previously produced RPC "no responders" errors in the log.

- **Logs are easy to copy now — on phones too.** Every log console (logs view, camera and plugin logs, update console) has a copy button that copies the current selection. On touch devices, selecting works like native text selection: long-press a line to select it, keep holding and drag to extend across lines (scrolling past the edge included), then tap the copy button — previously there was no way to copy log output on mobile at all. Install logs also render at the correct width in every console now.

- **Plugin installs no longer time out in the interface.** Installing or updating a plugin aborted client-side after 30 seconds while the server was still busy running npm — the console kept streaming, but the result was reported as a failure. Installs now get the time they actually need.

- **Server updates via the launcher no longer collide with the running server on Windows.** The `camera.ui` launcher swapped the server's files while the server was still running, which Windows refuses for files in use — a server update could fail halfway through. The update is now downloaded and verified in the background as before, but the actual swap happens during the restart that follows the update, when nothing holds the files anymore. An interrupted swap is picked up and completed on the next start. (Ships with the updated `camera.ui` launcher package.)

- **Plugins can be updated and uninstalled on Windows again.** Updating or removing a plugin failed with "EPERM: operation not permitted" because the plugin process was still running and Windows refuses to move or delete a folder that is in use. A running plugin is now stopped before its files are touched and started again afterwards — on an update it comes back up on the new version right away, and if an update fails the restored previous version is restarted.

- **No more red pip "not on PATH" errors during Python setup on Windows.** Installing Python dependencies logged pip's harmless "scripts are not on PATH" notices as errors on Windows. The scripts are never used via PATH, so pip is now told not to warn about them.

- **Cloudflare tunnels work on Windows again.** The bundled `cloudflared` binary was installed without the `.exe` extension, which Windows refuses to execute — every tunnel start failed with a "spawn ENOENT" error, and with a named or managed tunnel configured this even crashed the whole server in a restart loop. The binary now gets the proper extension on Windows, the leftover broken download is cleaned up automatically, and a failure to start `cloudflared` can no longer take the server down.

- **Remote clients no longer lock themselves out after a tunnel URL change.** The server now announces its remote URL (Cloudflare quick tunnel, named tunnel or custom domain) only after verifying it resolves on public DNS and answers a health check. Previously, apps learning a brand-new quick-tunnel hostname too early cached the failed DNS lookup and couldn't reconnect for several minutes after a server restart.

- **Dashboard snapshots now refresh automatically.** Camera cards on the dashboard subscribe to the server's snapshot auto-refresh again — previously the pushed snapshots never reached the dashboard, so the preview images (and now the age badge) stayed frozen until a page reload or manual refresh.

- **The plugin pairing dialog now has copy buttons.** When connecting the NVR plugin to cameraui.com, the link and the pairing code can be copied and selected. Before there was no way to copy either one, especially in the desktop app.

## [2.0.10]

### Added

- **MQTT triggers can now react to a value inside a JSON message.** An MQTT message trigger offers a match mode: fire on any message on the topic, on an exact payload, or on a specific value at a path inside a JSON payload — for example a field like `output` being `true`, including nested fields. Since most smart-home devices publish JSON, a flow can now trigger on exactly the state you care about without adding a separate condition step.

- **Sensor values in automations can be driven by a variable.** When controlling a sensor (or checking one in a condition), the value field has a variable toggle: instead of a fixed number or option, you can insert a value carried by the trigger — for example set a light's brightness from an incoming MQTT message with `{{ mqtt.brightness }}`.

- **Audio can be disabled per camera source.** Each source in the camera's settings has a "Mute audio" toggle that removes the audio track entirely — live view, recordings and connected integrations then receive video only. Useful for cameras with a broken or unwanted audio stream.

### Fixed

- **Automations using an MQTT trigger or publish action can now be saved.** Adding an MQTT message trigger or an MQTT publish action to a flow failed to save with a validation error; these node types are now accepted.

## [2.0.9]

### Fixed

- **The interface stayed a blank white screen on Windows.** The server started fine, but the desktop app only ever showed white, and other devices on the network couldn't reach it either. On Windows the server was listening on IPv6 only, so any connection over IPv4 — which is how the app and most local devices connect — was refused. The server now listens on IPv4 on Windows, so the interface loads again and the server is reachable from phones and other computers.

- **Python plugins couldn't reach external services over HTTPS.** Plugins such as Wyze failed to log in with a TLS certificate error (`CERTIFICATE_VERIFY_FAILED`) because the bundled Python interpreter ships without a certificate authority store. camera.ui now provisions one for it, so plugins can verify secure connections again.

- **Pairing a discovered HomeKit camera failed with "Unexpected end of JSON input".** A successful pairing returned no data to parse, which aborted the flow even though the camera had actually paired. Pairing now completes and adds the camera.

- **Empty camera snapshots are no longer treated as valid.** When go2rtc momentarily couldn't produce a frame it could return an empty image, which was stored as a blank thumbnail; camera.ui now treats a zero-byte frame as a failure instead.

- **Adopted cameras no longer reappear under "Discovered".** After adding a discovered camera (e.g. an ONVIF camera found via go2rtc), it kept showing up in the Discovered list on the next scan. camera.ui now matches an already-added camera against its discovered entry by the camera's real address, so it stays out of the list once adopted.

## [2.0.8]

### Fixed

- **The server failed to start on 2.0.7.** Fresh installs never came up and existing installs crash-looped after their next restart. If you are on 2.0.7, update to this version.

## [2.0.7]

### Added

- **Virtual sensors.** You can now create sensors that camera.ui controls itself, with no plugin involved — for example a doorbell for a camera that has no physical button, or a switch, contact, occupancy, smoke, leak, light, siren, lock, garage or security-system sensor. Create and manage them per camera under the camera's **Settings → Virtual Sensors**. Once created, a virtual sensor behaves exactly like a plugin sensor: control it from the camera's overview, use it in automations, or drive it from an external device through a webhook automation (the camera.ui equivalent of mapping an external button as a doorbell).

- **MQTT integration.** camera.ui now speaks MQTT. It runs a built-in broker (or connects to your existing external one), publishes camera and sensor state, and accepts commands — with optional Home Assistant auto-discovery, so your cameras and sensors appear as entities in Home Assistant automatically. MQTT is also wired into automations: trigger a flow from an incoming MQTT message, and publish a message as an automation action. Configure it under **Settings → MQTT**.

- **Filter recordings to only those with footage.** The Recordings filter sidebar gains an "Only events with recordings" toggle, so detection events that never produced a saved clip can be hidden.

### Changed

- **Adding a camera is simpler.** The stream source is now a single field where you paste the complete URL including the scheme (e.g. `rtsp://user:pass@host:554/stream`), instead of a separate protocol dropdown plus a chip field that required pressing Enter to save each entry. The protocol is detected automatically and shown below the field, and the help and test buttons enable once a supported protocol is recognized.

- **Automation sensor steps are much easier to configure.** In a "control sensor" action or a "sensor state" condition, each property now shows a readable label (e.g. "Ring", "Current state") instead of the raw key, and the value field matches the property's type — a toggle for on/off, a number stepper with +/−, and a dropdown with named options for states like Locked/Unlocked or Armed/Disarmed. Doorbell and other trigger sensors can now also be targeted by a control-sensor action.

- **Detection zones and crossing lines are listed in camera settings.** The Zones section now lists each zone, privacy mask and crossing line with its color and name; the pencil opens the editor already on the right tab with that entry selected, and each can be deleted straight from the list.

### Fixed

- **Shutting down no longer hangs for a few seconds.** Stopping the server or quitting the desktop app could sit through a 5-second timeout before force-quitting, because of active connections.

- **Python plugins can reach HTTPS services.** Python plugins now start with a CA certificate bundle, so plugins that call HTTPS APIs (e.g. cloud services) no longer fail with certificate-verification errors.

- **Cameras with special characters in their credentials are discovered correctly.** Usernames and passwords are now URL-encoded when probing a discovered camera through go2rtc, so credentials containing characters like `@` or `:` no longer break the connection.

- **Minor UI polish** across the plugin-detail and version dialogs, the zone editor, and the console.

## [2.0.6]

### Added

- **Discovered cameras now show their network address.** The Cameras view lists the address in its own column, and the connect dialog shows it above the credential fields — so several cameras of the same model can be told apart before adopting one. Cameras discovered by the server and by plugins both report it (plugins need an update to the latest SDK to provide it).

- **More timelapse speeds in the recordings export.** The timelapse interval now also offers 2, 3, 4 and 5 minutes.

- **Plugins flag compatibility problems with a warning icon.** A yellow warning next to a plugin's name explains, on hover, when it asks for a newer camera.ui or Node.js version than you're running (the plugin still starts) or can't run on this system's OS/CPU (it won't start) — so a plugin misbehaving after an update is easier to spot.

### Changed

- **The Configuration editor switches between camera.ui and go2rtc with tabs.** The two configs were previously toggled through an easy-to-miss floating button; explicit tabs at the top now show which config is being edited.

- **Console polish.** The log-level filter is a single "Levels" menu with toggles instead of a row of buttons, and the empty state matches the rest of the app (centered icon and text).

- **Backups get more time.** Creating, restoring and downloading a backup now allows up to 5 minutes instead of 30 seconds, so larger installs no longer hit a timeout mid-backup.

### Fixed

- **Windows: the server crash-looped on startup.** go2rtc (and the remote tunnel) failed to launch with `spawn UNKNOWN` because they were started with a relative working directory, which Windows rejects — so the whole server never came up. They now start without it.

- **Restoring a backup during First Steps was blocked.** The restore step reported "Password change required before first use" and couldn't continue; restoring is now permitted during the initial setup.

- **Restoring a backup onto a different machine left the server unreachable** ("Cannot reach your home server", and cloud/mobile access broke). The restored server is reachable on its own network again. You may need to connect cloud access again and sign in.

- **Backups and restores no longer run concurrently.** Starting a backup while another backup or restore is running (a second tab, another user, or a scheduled backup) is rejected with a clear message instead of doing the same heavy work twice — and two restores can no longer interleave, which could corrupt the server's storage.

- **Failed recording downloads now say so.** Downloading or exporting an event that fails (for example an NVR licensing problem) shows an error with the actual reason instead of failing silently.

- **A stalled live-stream viewer no longer grows the server's memory.**

- **Motion detection reconnects properly after stream errors.** When the detection or audio stream dies with a read error, the worker now logs the reason and reconnects with backoff instead of treating it like a stream that simply ended.

- **Snapshot fetches release the camera connection immediately.** Grabbing a snapshot frame kept its stream connection and decoder open longer than needed; they are now closed as soon as the frame is captured.

- **The connection banner no longer flips between "Connecting…" and "Reconnecting…".** While retrying, the banner alternated between the two labels on every attempt. It now shows "Connecting to your home server…" for the whole first-time connect and "Reconnecting…" only after an established connection was lost.

- **Changing remote-access settings over remote access no longer fails with a 502.** Switching the connection mode (e.g. Cloudflare to custom domain) from the mobile app or a remote session tore down the tunnel the request itself came through, so the confirmation could never arrive. The server now confirms the change first and applies it right after; the app then reconnects over the new route.

## [2.0.5]

### Changed

- **Plugin storage was rebuilt.** Each plugin now keeps its settings in a single, self-contained file instead of an embedded per-plugin database. This change was necessary so that Node, Python, and Go plugins all read and write their configuration in exactly the same format — previously each language used its own database engine, which made behavior inconsistent between plugins and fragile in setups where a plugin runs on a remote worker (the master/worker model). The new format is shared by all three runtimes, and each plugin's data now has a single, unambiguous owner, which makes remote-hosted plugins and enable/disable/restart noticeably more stable.

  **Your data migrates automatically.** The first time each plugin starts after this update, its existing settings are converted to the new format — no action is required. Your old data is left in place as a fallback, and a backup is written alongside the new file.

  **If a migration should fail**, the affected plugin starts with default settings. In that case you may need to set that plugin up again — for example, re-pair HomeKit, or sign in again in the NVR plugin. Your recordings are never affected.

- **Enabling or disabling a plugin no longer blocks.** The action returns immediately and the interface now reflects the plugin's real state (started / error) as it happens, instead of the request hanging while the plugin shuts down.

- **Faster, cleaner plugin shutdown.** Plugins now shut down in a defined order with bounded timeouts, so stopping or restarting a plugin — and shutting down the server — completes quickly and reliably instead of waiting on slow teardown steps.

- **Desktop app: fixed unclickable controls** in the camera drawer and dialogs that overlapped the window's title-bar drag area.

- **Faster stream startup for newly added cameras.** Cameras discovered or adopted via ONVIF, HomeKit, and Dahua/dvrip now enable hot-mode and stream preloading by default; ONVIF streams whose profile makes an eager connect unsafe stay lazy.

### Added

- **Option to delete a plugin's data when uninstalling.** The uninstall dialog now offers "Also delete stored plugin data (settings, databases, caches)". Left off, your settings survive a reinstall; turned on, the plugin's storage is wiped. Recordings and other protected folders are preserved. This cannot be undone.

- **Unread-notification badge on the browser tab.** The favicon now shows a live badge for unread notifications.

- **Beta update channel.** A "Beta updates" toggle in System settings lets you opt into beta releases; the choice persists across sessions (and sets the update source on mobile). The old toggle and a redundant version row were removed from the About page.

- **Tunable PTZ autotracking.** Autotrack gains three settings — tracking speed (how aggressively the camera re-centers), motion prediction / lead frames (aim ahead of a moving target; 0 disables), and pan-rate calibration (per-camera step-size tuning for under- or overshoot).

- **Allow plugin build scripts.** A new toggle in the Plugins view controls whether plugin dependency installs may run npm lifecycle and native-build scripts. Off by default (dependencies install with scripts ignored); enable only for plugins you trust.

- **Low-disk warning in Recordings settings.** When the storage volume is small, a banner now explains that recordings will rotate frequently to keep space free.

### Fixed

- **Duplicate cameras.** A camera a plugin already manages is no longer added a second time when a duplicate "camera added" event arrives.

- **Plugin events now respect plugin state.** Camera added and released events are only delivered to plugins that are installed, enabled, and actually running, and these calls now time out instead of blocking on an unresponsive plugin.

- **Notifications without a title** are no longer published.

- **Windows: no more flashing console windows** from the background processes (streaming, plugin runtimes, tunnel, and installer) started by the server.

- **ONVIF cameras that expose MJPEG.** Discovery now prefers H.264/H.265 for the decodable roles, orders streams by real resolution, and picks a sensible snapshot source; a warning is logged when a camera offers only MJPEG.

- **Camera discovery for URLs without a hostname.** Path-only or scheme-relative inputs now resolve via the URL path instead of failing.

- **HomeKit pairing.** The pairing request is now sent as form-urlencoded, so pairing a HomeKit camera works again.

- **Recordings export dialog no longer pre-selects every camera** when none were chosen — it opens with an empty selection so you choose explicitly.

- **Windows crash on backslash paths.** A config value containing a Windows path (e.g. `C:\Users\…`) no longer crashes the server — the generated NATS config now escapes backslashes correctly.

## [2.0.4]

### Fixed

- **Default settings page could point to a page that doesn't exist.** The "default settings page" option under Settings > Appearance listed an "Instances" entry that has no matching page (selecting it led to a dead route) and was missing "Notifications". The list now matches the actual settings pages, and any previously saved invalid choice falls back to Account.
- **Interface language detection.** Regional system locales now resolve to their base language (e.g. `de-AT` and `de-CH` map to German), and any unsupported system language falls back to English.

## [2.0.3]

### Fixed

- **Plugin installs failed in the desktop app.** Installing or updating a plugin tried to launch a system `npm`, which the desktop app doesn't ship, so it failed with `spawn npm ENOENT`. The desktop app now uses its own bundled npm to install plugin dependencies.

## [2.0.2]

### Added

- **Custom ffmpeg path.** A new optional `ffmpegPath` config setting points camera.ui at a specific ffmpeg binary. When set and the file exists it takes precedence over the bundled one; otherwise the bundled ffmpeg (recommended) or system `ffmpeg` is used.

### Fixed

- **Snapshots and streams could fail with `ffmpeg: executable file not found`.** When the bundled ffmpeg wasn't detected at first launch, go2rtc's ffmpeg path fell back to a bare `ffmpeg` and stayed there even once the bundled binary became available. The path now re-points to the bundled ffmpeg on every start.

## [2.0.1]

### Added

- **Bind address option.** A new `host` config setting controls which address the server listens on (default `::`), so you can bind to a specific interface or to `127.0.0.1` behind a reverse proxy.
- **Release notes before updating.** The server update dialog now shows the release notes for the target version, so you can see what changed before you confirm.

### Fixed

- **Server wouldn't start with IPv6 disabled.** Binding to the IPv6 wildcard (`::`) now falls back to IPv4 (`0.0.0.0`) when IPv6 is turned off at the kernel level.

## [2.0.0]

camera.ui v2 is a **complete rewrite** — a new server, a new interface, and a new architecture. Listing every change here wouldn't do it justice; instead:

- **What camera.ui is now:** see the [documentation](https://docs.cameraui.com)
- **Coming from v1?** v2 is a fresh start — please read [Getting started](https://docs.cameraui.com/intro/getting-started)

Changes after this release will be documented here as usual.
