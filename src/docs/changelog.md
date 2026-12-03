---
title: 📜 Changelog
---

> [!WARNING]
> The package should be considered "early alpha" and can change **significantly** between releases, even between minor version numbers.

To get more background on the changes we make, join our [Discord](https://audiotool.com/discord).

## 0.0.21 & 0.0.22

**The SDK now uses [protobuf-es v2](https://protobufes.com/) and [Connect v2](https://connectrpc.com/docs/web/getting-started), which only affects you if you use the raw API directly.** That means the proto messages of the `api` module, for example as arguments or results of `client.projects`, `client.samples` or the other API clients. Entities and the document API (`t.create`, `t.update`, queries, ...) don't change.

`client.audioGraph` was removed, together with its types in the `api` module, because it was removed from the Audiotool API. To draw the waveform of a sample, use `getWaveformUrl` of {@link api.SampleMeta}.

<details>
<summary>Breaking protobuf-es changes</summary>

These only affect you if you use the raw API. See the [protobuf-es migration guide](https://protobufes.com/reference/migrating-from-v1/#update-your-code) and the [Connect migration guide](https://github.com/connectrpc/connect-es/blob/main/MIGRATING.md) for all details.

- **Messages are plain objects.** Messages like `Project` or `Sample` are now types, not classes. They no longer have methods like `toBinary()`, `toJson()`, `clone()` or `equals()`. Use the functions from `@bufbuild/protobuf` together with the message schema, which is exported next to each message as `<Message>Schema`:

  ```ts
  import { create, toBinary, fromBinary, isMessage } from "@bufbuild/protobuf"
  import { ProjectSchema } from "@audiotool/nexus/api"

  // was: const project = new Project({ displayName: "My project" })
  const project = create(ProjectSchema, { displayName: "My project" })

  // was: const bytes = project.toBinary()
  const bytes = toBinary(ProjectSchema, project)

  // was: const copy = Project.fromBinary(bytes)
  const copy = fromBinary(ProjectSchema, bytes)

  // was: copy instanceof Project
  isMessage(copy, ProjectSchema)
  ```

  Request arguments still accept plain objects, so calls like `client.projects.getProject({ name })` don't change.
- **Services are descriptors.** Services like `ProjectService` are still exported under the same names, but they are now Connect v2 service descriptors. If you build your own client from them, use `createClient` from `@connectrpc/connect` v2.
- **{@link api.RetryingClient}** now uses the protobuf-es v2 types: requests are `MessageInitShape<typeof XSchema>`, responses are the plain message types.
- **Well-known types** moved to `@bufbuild/protobuf/wkt`. For example, use `timestampDate(timestamp)` instead of `timestamp.toDate()`, and `anyPack(schema, message)` / `anyUnpack(any, schema)` instead of `Any.pack(message)` / `any.unpackTo(...)`.
- **Enum reflection:** `proto3.getEnumType(Enum)` is gone. Use the enum schema instead, e.g. `PluginTypeSchema.value[PluginType.FMX].name`.
- **Custom transports:** if you pass your own `transport` to `createAudiotoolClient`, it must return a Connect v2 transport. `opts.typeRegistry` is now a protobuf-es v2 `Registry`; pass it to the transport as `jsonOptions: { registry: opts.typeRegistry }`.
- **Dependencies:** the SDK now depends on `@bufbuild/protobuf` v2 and `@connectrpc/connect`, `@connectrpc/connect-web` and `@connectrpc/connect-node` v2. If your app imports these packages itself, update them too.

</details>

### Bug fixes

- **Duplicate transaction after a re-home:** if the transaction sender and receiver lost the document server at the same time, the SDK could re-home twice and send an already confirmed transaction to the new server again. It now re-homes once.
- **Node process didn't exit after a sample upload:** after `client.samples.upload` finished, the SDK kept the stream that waits for processed samples open, so Node scripts never exited. It now closes the stream once no upload is waiting.

## 0.0.20

### New entities

- {@link entities.TinySampler}, {@link entities.TinySamplerSample} and {@link entities.TinySamplerSampleLayer}: a sampler that maps samples to keys and velocity ranges. You can create presets for it and apply presets to it, like for other devices.
- {@link entities.FmxDevice}: the NXS plugin device. It can't be used in presets yet.

### NXS plugins

- **`client.plugins`** ({@link api.PluginsAPI}): find NXS plugins with `search` (use `owner: "me"` for your own), load a plugin with `get` (by name, or from an `fmxDevice` in a project), upload an `.fmx` file with `upload`, and check a file against the plugin rules with `validate`. A loaded plugin knows the names, ranges and choices of its parameters, and converts values between the parameter's own units and the normalized values stored in the device. `get` caches downloads with `WeakRef`s.
- **{@link document.TransactionBuilder.createDeviceFromPlugin}** creates a device for a plugin, with the plugin's name and the default value of every parameter.
- **`client.pluginServices` and `client.pluginAssets`**: the raw plugin services, for example to upload plugin icons.
- New guide: [NXS Plugins](./nxs-plugins.md).

### New fields

- `config.keyIndex` and `config.scaleIndex`: the key and scale of the project.
- `noteSplitter` channels: `rangeLowerLimitPitch`, `rangeUpperLimitPitch`, `transposeSemitones` and `velocityRangeFadeFactor`.

### Bug fixes

- **Byte fields from other participants:** the SDK threw when another participant changed a byte field, for example the plugin state of a {@link entities.FmxDevice}. It now applies the change.
- **Presets with duplicate entities:** creating a preset could add the same relative entity twice, for example when two patterns share a groove. Applying such a preset threw `duplicate entity id`. Both are fixed, and presets that were already saved this way now apply without an error.
- **Presets that grabbed other devices' entities:** creating a preset for a device could include patterns of other devices that share a groove (or layers of other tiny samplers that share a sample). It now only includes entities that belong to the device, plus the entities they use.
- **Missing preset relatives:** presets for Bassline and Helmholtz now include the custom micro tuning, and presets for Rasselbock now include the groove, when the device uses one.
- **Cloning entities with byte fields** no longer breaks the byte field.
- Errors thrown by the SDK are now always `Error` objects, never strings.
- **Large responses in Bun:** with `createNodeTransport`, Bun failed to decompress larger API responses, for example a page of 50 projects (`decompression failed`). The transport now asks the server not to compress responses when it runs in Bun.

### Connection changes

- **Retries back off exponentially:** failed API calls are now retried after 2 seconds, then 4, 8, and so on, up to 30 seconds. Before, the SDK retried every 2 seconds.
- **Dead connections are detected faster:** a ping to the document server now times out after 5 seconds. If it times out, the SDK reconnects, and resends transactions that were not confirmed.
- **Re-homing:** if a project moves to a different document server, the SDK now asks the backend for the new server and reconnects to it. Unconfirmed transactions are resent. Before, the SDK threw an error.
- **Calls to the document server that time out are retried**, with a short backoff of at most 2 seconds.
- **Document stuck after a short disconnect:** if the connection dropped and came back while the document was still loading, every later `modify` call waited forever. This is fixed.

### Other changes

- Applying many changes at once is faster: modifications are validated in batches, and removing entities with many listeners is quicker.
- Updated dependencies, including `uuid` 14.
- `@bufbuild/protobuf` is no longer pinned to exactly 1.10.0, resulting in a cleaner dependency tree.

## 0.0.19

### Bug fixes

- **Fixed a crash in minified builds:** creating or updating an entity with a nested object field could throw `TypeError: Cannot read properties of undefined (reading 'slice')` when the app was minified. The SDK mistook the nested object for a pointer, because it compared class names, and minifiers shorten class names.

## 0.0.18

### New fields

These entity fields are new. You can read and modify them:

- `mixerChannel.auxSendsArePreGain` and `mixerGroup.auxSendsArePreGain`: if `true`, the aux sends branch off before the main fader (pre fader). By default, they branch off after it (post fader).
- `stompboxChorus.mix`: the new mix knob on the Chorus.
- `stompboxFlanger.mix`: the new mix knob on the Flanger.
- `stompboxStereoDetune.mix`: the new mix knob on the Stereo Detune.
- `autoFilter.spectrumModeIndex`: changes what the Auto Filter shows on the desktop. This is purely visual.

### Breaking changes

- `favoritedByUser` was removed from {@link api.SamplePending} and from the `Sample` message, because the API no longer returns it.
- `default` was removed from `NumberPrimitive` and `BooleanPrimitive` (returned by {@link document.getSchemaLocationDetails}). The protos no longer define default values.

### Other changes

- **Synced 73 default values** from the DAW to the SDK. Newly created devices now sound like devices created in the DAW. If your app relies on default values, check the result. For example, Helmholtz now uses a C major scale, and the mixer compressor has faster attack and release times.
- **More robust syncing:** the SDK no longer throws when another participant changes a field that this SDK version doesn't know. It ignores the change instead.

### Changes in how the engine interprets some values

Our recent changes described in [Fighting sound mismatches (part 1)](https://www.audiotool.com/blog/fighting-sound-mismatches-pt1) can affect your app as well. Some of them are not in that post's changelog, so they are listed here. **Only check these if you use the features.** We expect most apps to be unaffected.

- **Machiniste channel filter frequency** (`machiniste.channels[i].cutoffFrequencyHz`): the engine now interprets this value differently. A value in Hz now corresponds to the actual filter frequency in Hz.
- **Automation of the Orbit filter frequencies and the Stereo Enhancer tone**: automation lanes of `graphicalEQ.filter1.frequencyHz`, `graphicalEQ.filter2.frequencyHz` and `stereoEnhancer.frequencyHz` are now interpreted differently.
- **Empty automation regions** now behave differently, as described in the blog post.
- **Stompbox Phaser depth** (`stompboxPhaser.mix`): the parameter and its automation lane now behave like a regular mix parameter. Before, `0` meant a 10% mix. Now, `0` means 0%. To keep the old sound, remap every value (including automation) from `[0, 1]` to `[0.1, 1]` with `x * 0.9 + 0.1`.

## 0.0.16 & 0.0.17

New sample API, helper methods to:

- download a sample
- upload a sample
- insert a sample into a project

Check {@link api.SamplesAPI} and {@link document.TransactionBuilder.insertSample} for more infos.
If you're working with samples, we think it's much easer to use - give it a look!

## 0.0.15

- **Updated Consolidation Logic** - for a more robust experience modifying projects alongside other participants
- **Updated defaults** - newly created entities now match the DAW
- **New Goodies in {@link api.PresetsAPI}**:
  - use `at.presets.getInstrument("marimba")` to get the marimba instrument
  - use `at.presets.getDrums("jazz-kit")` to get the jazz drum kit
  - use `at.presets.getInstrument(8)` to use instrument with GM Program number `8` (see \[1\])
  - use `at.presets.getDrums(8)` to get the Room Kit (available programs: 0, 8, 16, 24, 25, 32, 40, 48)
  - use `at.presets.gmInstruments` to get a list of all GM instruments, incl. `.displayName`, `.description`, and `.program` to get the GM number.
  - use `at.presets.gmDrums` to get a list of all GM drums, like the other one
  - usage:
  ```ts
  const preset = await at.presets.getInstrument("pan-flute")
  await nexus.modify((t) => {
    // all GM instruments are gakki devices
    const gakki = t.createDeviceFromPreset(preset)
  })
  ```

See a list of all available instruments at {@link api.GmInstrumentSlug}, drums at {@link api.GmDrumSlug}.

\[1\]: For background on GM program numbers, see [General MIDI on Wikipedia](https://en.wikipedia.org/wiki/General_MIDI). Many listings show programs as 1–128; in this SDK they are 0-indexed per MIDI 1.0.

## 0.0.13 & 0.0.14

### Breaking Changes

- **New authentication API** - `audiotool()` replaces `getLoginStatus()` and returns the client directly when authenticated
- **Flattened API** - Services are now directly on the client:
  - `client.api.projectService` → `client.projects`
  - `client.api.userService` → `client.users`
  - `client.api.sampleService` → `client.samples`
  - `client.api.projectRoleService` → `client.projectRoles`
  - `client.api.presets` → `client.presets`
  - `client.api.audioGraphService` → `client.audioGraph`
- **Renamed `createSyncedDocument` to `open`** - More intuitive: `client.open("...")`
- **`createAudiotoolClient()` signature changed** - Now takes `{auth, transport}` instead of `{authorization}`
- **Removed exports**: `getLoginStatus`, `LoggedInStatus`, `LoggedOutStatus`, `LoginStatus`, `AudiotoolAPI`, `createAudiotoolAPI`

### New Features

- New `@audiotool/nexus/node` export for Node.js/Bun/Deno server-side usage
- Fixed Vite browser builds - main entry no longer imports Node.js-specific code
- Added `createServerAuth()` for using browser OAuth tokens server-side
- Added `createPATAuth()` for PAT-based authentication
- Added `exportTokens()` to authenticated client for server-side token handoff

**Prompt for an agent:**

```markdown
Migrate my code from @audiotool/nexus 0.0.12 to 0.0.14. Apply these changes:

1. Replace `getLoginStatus({clientId, redirectUrl, scope})` with `audiotool({clientId, redirectUrl, scope})`.
   - `status.loggedIn` becomes `at.status === "authenticated"`
   - `!status.loggedIn` becomes `at.status === "unauthenticated"`
   - `status.login()` / `status.logout()` become `at.login()` / `at.logout()`
   - `status.getUserName()` becomes `at.userName` (sync, no await)

2. Remove `createAudiotoolClient({authorization: status})`. When `at.status === "authenticated"`,
   `at` IS the client — use it directly.

3. Replace `client.api.projectService` with `client.projects`,
   `client.api.userService` with `client.users`,
   `client.api.sampleService` with `client.samples`,
   `client.api.projectRoleService` with `client.projectRoles`,
   `client.api.presets` with `client.presets`,
   `client.api.audioGraphService` with `client.audioGraph`.

4. Replace `client.createSyncedDocument({project: url})` with `client.open(url)`.

5. For Node.js: add `import { createNodeTransport, createDiskWasmLoader } from "@audiotool/nexus/node"`
   and pass `transport: createNodeTransport(), wasm: createDiskWasmLoader()` to `createAudiotoolClient`.

6. Remove imports of: getLoginStatus, LoggedInStatus, LoggedOutStatus, LoginStatus,
   AudiotoolAPI, createAudiotoolAPI — these no longer exist.

7. The Beatbox 8 and Beatbox 9 drum machines now map MIDI notes to drum sounds
   following the General MIDI percussion standard (matching Gakki and MIDI files).
   If your code writes notes to bb8/bb9 pattern steps by MIDI key number, use this
   mapping (same for all three: bb8, bb9, Gakki):

   | Key | Note | Drum Sound         | Key | Note | Drum Sound     |
   | --- | ---- | ------------------ | --- | ---- | -------------- |
   | 35  | B0   | Acoustic Bass Drum | 59  | B2   | Ride Cymbal 2  |
   | 36  | C1   | Bass Drum 1        | 60  | C3   | Hi Bongo       |
   | 37  | C#1  | Side Stick         | 61  | C#3  | Low Bongo      |
   | 38  | D1   | Acoustic Snare     | 62  | D3   | Mute Hi Conga  |
   | 39  | Eb1  | Hand Clap          | 63  | Eb3  | Open Hi Conga  |
   | 40  | E1   | Electric Snare     | 64  | E3   | Low Conga      |
   | 41  | F1   | Low Floor Tom      | 65  | F3   | High Timbale   |
   | 42  | F#1  | Closed Hi Hat      | 66  | F#3  | Low Timbale    |
   | 43  | G1   | High Floor Tom     | 67  | G3   | High Agogo     |
   | 44  | Ab1  | Pedal Hi-Hat       | 68  | Ab3  | Low Agogo      |
   | 45  | A1   | Low Tom            | 69  | A3   | Cabasa         |
   | 46  | Bb1  | Open Hi-Hat        | 70  | Bb3  | Maracas        |
   | 47  | B1   | Low-Mid Tom        | 71  | B3   | Short Whistle  |
   | 48  | C2   | Hi Mid Tom         | 72  | C4   | Long Whistle   |
   | 49  | C#2  | Crash Cymbal 1     | 73  | C#4  | Short Guiro    |
   | 50  | D2   | High Tom           | 74  | D4   | Long Guiro     |
   | 51  | Eb2  | Ride Cymbal 1      | 75  | Eb4  | Claves         |
   | 52  | E2   | Chinese Cymbal     | 76  | E4   | Hi Wood Block  |
   | 53  | F2   | Ride Bell          | 77  | F4   | Low Wood Block |
   | 54  | F#2  | Tambourine         | 78  | F#4  | Mute Cuica     |
   | 55  | G2   | Splash Cymbal      | 79  | G4   | Open Cuica     |
   | 56  | Ab2  | Cowbell            | 80  | Ab4  | Mute Triangle  |
   | 57  | A2   | Crash Cymbal 2     | 81  | A4   | Open Triangle  |

   If your existing code used the old bb8/bb9 mapping (where notes were assigned
   to pads in a different order), update the note numbers to match the table
   above. The same note numbers now work across bb8, bb9, and Gakki, so any
   drum-writing helper you have can be unified.
```

## 0.0.12

- updated networking code to work better in node.js: Connection no longer hangs on creation, and termination after `nexus.stop()` is faster.

## 0.0.11

- ~~`AudiotoolClient.createSyncedDocument`~~ (now: `open`) changed it's signature: `mode: "online"` is no longer needed - the document is always
  online and synced:

  ```
  const client = ...
  const nexus = await client.createSyncedDocument({ project})
  ```

- new function {@link index.createOfflineDocument}, allowing you to create offline documents without any network calls:

  ```
  const nexus = createOfflineDocument()
  ```

## 0.0.10

- enable creating multiple synced documents at once
- enable stopping an old document from syncing so it can be thrown away: {@link index.SyncedDocument.stop}.
  This will flush all existing modifications to the backend, then prohibit from using anything
  in the document other than {@link index.SyncedDocument.queryEntities}.
- improved link formatting in docs

## 0.0.9

- fixed bug in project synchronization logic that resulted in exceptions in certain situations
- internal restructuring in preparation for open sourcing
- validator wasm got a perf boost, reducing load time of projects

## 0.0.8

Change README file shown on npm.

## 0.0.7

### Internal Changes

- improved load time of package drastically by fetching wasm from CDN when running the package in the browser
- added tests for bun, node.js, and browser, preparing for CI tests
- restructure repo preparing to open source

### Documentation

- wrote document [Overview](./overview.md), giving a high level introduction of the package's functionality, and absorbing previous pages "Transaction Management", "Queries and Navigation", "Events and Changes", and "Core Concepts"
- rename "API Wrappers" to "API", rewrote, absorbed "Presets"
- improved docs of various typescript elements

### API

A few exports were moved around, otherwise no change.

## 0.0.6

We're now on npm! 🥳

Install the package with:

```sh
npm install @audiotool/nexus
```

### API

- refactored and simplified authentication. [Managing User Login](./login.md)
- updated the API bindings to the newest version, some change slipped through the last time

### Documentation

- updated [Getting Started](./getting-started.md), [Managing User Login](./login.md), and the quick start example in the [index](./README.md)

## 0.0.5

This is a big update with lots of changes! Existing apps will sadly break, but we hope these updates will make writing nexus apps
more fun and easy to use!

Here's a summary:

- the ability to self host your app!
- the new gakki soundfontplayer & audio region repitching: {@link entities.Gakki}, {@link entities.AudioRegion.pitchShiftSemitones}.
- a major revision of the entire API structure - hopefully the last one!

> [!NOTE]
> You must update your package to keep your app working, older versions won't work anymore.

The biggest changes in the API revision are:

- The `DesktopPlacement` message is gone. It's content (`x`/`y` position and `display_name`) is now directly inside the messages that `DesktopPlacement` used to point to: `t.create("tonematrix", {positionX: 2, positionY: 3, displayName: "foo"})`
- The `Stagebox` message is gone - the `MixerMaster` (formerly: `MixerOut`) contains the stagebox's `x/y` positions directly
- Mixer strips don't have to point to the `MixerMaster` (formerly: `MixerOut`) anymore:
  - Channels, Group and Aux strips don't have to be connected to the master anymore, they're implicitly connected
  - `MixerStripCable` renamed to `MixerStripGrouping`, and is used purely for grouping strips

These changes address the issue where API users:

- forget to add `DesktopPlacement` -> device not visible on the desktop
- forget to add `Stagebox` -> stagebox not visible on the desktop
- forget to add a `MixerStripCable` -> mixer strip not shown, nothing audible

Now you can forget all these things for good!

Further, the SDK itself got an update in documentation & package names:

- new top level package names: `api-types` -> `api`, `entity-types` -> `entities`
- removed `Type` suffix for entity names: `TonematrixType` -> `Tonematrix`
- removed entity messages from api exports, confusing
- grouped entities at {@link entities}
- created an overview of all entities, see [Entities Overview](./entities.md)

Other important changes:

<details>
<summary>Other important changes</summary>

- `PatternRegions` on the timeline no longer have to have a pointer to the pattern device - the device is only referenced through the `PatternTrack` itself; the pattern index through the `pattern_index` field in the region.
- `Beatbox8`, `Beatbox9`, `Machiniste`: pattern step duration is set to an enum rather than tick duration
- **Hundreds of fields got better documentation and names**, and dozens got more sensible validity ranges.
- `CentroidChannels` can now properly be ordered using `order_among_channels`, a float-based ordering similar to tracks
- `Rasselbock` effects are ordered similarly: in an array of `float`s
- `WaveshaperAnchor`s can no longer generate an invalid waveshaper - 1 anchor point is always implicitly present

</details>

## 0.0.4

### API

- expanded subscription capabilities for event manager, see {@link document.NexusEventManager}:
  - `nexus.events.onCreate("*", ...)` to subscribe to _any_ entity being created
  - `nexus.events.onRemove("*", ...)` to subscribe to _any_ entity being removed
  - ```ts
    nexus.events.onCreate("...", () => {
      return () => console.debug("removed")
    })
    ```
    to subscribe to the removal of an entity that was just created

- added better "presets" API wrapper to more easily access presets. See ~~Presets~~

### Documentation

- Added default values & validity ranges to the documentation of fields in the "constructor types", the second argument e.g. for `t.create("foo", {...})`.

  This means you can now hover the parameter to see it's validity range:

  ![hover-example](./images/hover-parameter.png)

- Document what pointer fields point to by linking to all locations. See e.g. {@link entities.DesktopAudioCable.fromSocket}
- Remove default from required pointers; confusing because required pointers' default values will result in a transaction error
- Fix incorrect example in ~~Core Concepts~~
- Add documentation pages:
  - ~~Events and Changes~~
  - ~~Presets~~

### Bug Fixes

- fix a bug in the validator that would cause the removal of certain entities to result in a transaction errors when it shouldn't have

## 0.0.3

### API

- Expose new `Ticks` constants & conversion methods to more easily work with time units

### Documentation

- add links to `EntityQuery` to `Queries and Navigation` docs, links to `TransactionBuilder` to `Transaction Management` docs

## 0.0.2

### API

- started versioning package so we can communicate changes here
- remove `setPAT` & `hasPAT` from `AudiotoolClient`. Instead, pass the PAT directly to `createAudiotoolClient`. They relied on `localStorage`, making them harder to run on platforms other than the web. Users should manage the PAT themselves, and pass in when creating the client. For websites, you could use e.g. [localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).
- improve error message if calling `nexus.createTransaction()` before calling `nexus.start()`

### Documentation

- added instructions on how to get started with vite in [Getting Started](./getting-started.md)
- generate documentation on the target type of each entity (e.g. {@link entities.Heisenberg} "is" DesktopPlaceable, NoteTrackPlayer), which was missing. Added distinction between entity & objects.
- typos, wording, consistency

## 0.0.1

First release!
