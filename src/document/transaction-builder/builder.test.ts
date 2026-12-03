import {
  type Modification,
  ModificationSchema,
} from "@gen/document/v1/document_service_pb"

import { throw_ } from "@utils/lang"
import { beforeEach, describe, expect, it } from "vitest"
import type { NexusEntity } from "../entity"

import { create } from "@bufbuild/protobuf"
import {
  anyEntityToTypeKey,
  mustUnpackEntity,
  packedEntity,
} from "@document/entity-utils"
import { StompboxCrusherSchema } from "@gen/document/v1/entity/stompbox_crusher/v1/stompbox_crusher_pb"
import * as docpreset from "@gen/document/v1/preset/v1/preset_pb"
import { PresetSchema } from "@gen/preset/v1/preset_pb"

import { FMX_PARAMETER_SLOT_COUNT } from "@api/plugins/fmx-parameters"
import { NexusPreset } from "@api/preset-api"
import { NexusDocument } from "../document"
import { createWasmNexusValidator } from "../backend/document-service/wasm-nexus-validator"
import {
  nexusDocumentState,
  type NexusDocumentState,
} from "../document-state/state"
import type { PrimitiveField } from "../fields"
import { EntityQuery } from "../query/entity"
import {
  CallAfterSendError,
  transactionBuilder,
  type TransactionBuilder,
} from "./builder"
import { createDefaultEntityMessage } from "./create-default-entity"
import { type DevicePresetEntityType } from "./prepare-preset"
import { anyPack } from "@bufbuild/protobuf/wkt"
type TestContext = {
  builder: TransactionBuilder
  appliedModifications: Modification[]
  entities: NexusDocumentState
}

describe("transaction builder", () => {
  describe("throw after send", () => {
    beforeEach<TestContext>((ctx) => {
      ctx.builder = transactionBuilder({
        finish: () => {},
        applyModifications: () => {},
        query: new EntityQuery(),
      })
      ctx.builder.send()
    })

    it<TestContext>("should throw for create", (ctx) => {
      expect(() => ctx.builder.create("stompboxCrusher", {})).toThrow()
    })

    it<TestContext>("should throw for clone", (ctx) => {
      expect(() => ctx.builder.create("stompboxCrusher", {})).toThrowError(
        CallAfterSendError,
      )
    })

    it<TestContext>("should throw for cloneLinked", (ctx) => {
      expect(() => ctx.builder.cloneLinked()).toThrowError(CallAfterSendError)
    })

    it<TestContext>("should throw for update", (ctx) => {
      expect(() =>
        ctx.builder.update(null as unknown as PrimitiveField<number>, 22),
      ).toThrowError(CallAfterSendError)
    })

    it<TestContext>("should throw for tryUpdate", (ctx) => {
      expect(() =>
        ctx.builder.tryUpdate(null as unknown as PrimitiveField<number>, 22),
      ).toThrowError(CallAfterSendError)
    })

    it<TestContext>("should throw for remove", (ctx) => {
      expect(() => ctx.builder.remove("")).toThrowError(CallAfterSendError)
    })

    it<TestContext>("should throw for removeWithDependencies", (ctx) => {
      expect(() => ctx.builder.removeWithDependencies("")).toThrowError(
        CallAfterSendError,
      )
    })

    it<TestContext>("should throw for applyPresetTo", (ctx) => {
      expect(() =>
        ctx.builder.applyPresetTo(
          null as unknown as NexusEntity<DevicePresetEntityType>,
          null as unknown as NexusPreset,
        ),
      ).toThrowError(CallAfterSendError)
    })

    it<TestContext>("should throw for createDeviceFromPreset", (ctx) => {
      expect(() =>
        ctx.builder.createDeviceFromPreset(null as unknown as NexusPreset),
      ).toThrowError(CallAfterSendError)
    })

    it<TestContext>("should throw for createDeviceFromPlugin", (ctx) => {
      expect(() =>
        ctx.builder.createDeviceFromPlugin({
          displayName: "Vocoder",
          assetName: "pluginAssets/vocoder",
          defaultParameters: () => [],
        } as never),
      ).toThrowError(CallAfterSendError)
    })

    it<TestContext>("should throw for createPresetFor", (ctx) => {
      expect(() =>
        ctx.builder.createPresetFor(
          null as unknown as NexusEntity<DevicePresetEntityType>,
        ),
      ).toThrowError(CallAfterSendError)
    })

    it<TestContext>("should throw for send", (ctx) => {
      expect(() => ctx.builder.send()).toThrowError(CallAfterSendError)
    })
  })

  describe("methods", () => {
    beforeEach<TestContext>((ctx) => {
      ctx.appliedModifications = []
      ctx.entities = nexusDocumentState()
      ctx.builder = transactionBuilder({
        finish: () => {},
        applyModifications: (mods) => {
          // the transaction builder expects the updates to immediately be applied
          // to the passed entity query. We just create a mocked entity when the applied
          // modification is a create modification.
          for (const mod of mods) {
            ctx.appliedModifications.push(mod)
            ctx.entities.applyModification(mod)
          }
        },
        query: new EntityQuery({
          documentState: ctx.entities,
        }),
      })
    })
    describe("create", () => {
      it<TestContext>("should apply correct modification", (ctx) => {
        ctx.builder.create("stompboxCrusher", {})
        expect(ctx.appliedModifications.map(extractCreate)).toHaveLength(1)
      })

      it<TestContext>("should return the newly created entity", (ctx) => {
        const entity = ctx.builder.create("stompboxCrusher", {})
        const create =
          ctx.appliedModifications
            .map(extractCreate)
            .filter((x) => x !== undefined)[0] ?? throw_()

        expect(entity).toMatchObject({
          entityType: create.entityType,
          id: create.entityId,
        })
      })

      it<TestContext>("should create the correct entity", (context) => {
        const crusher = context.builder.create("stompboxCrusher", {})
        expect(context.appliedModifications).toMatchObject([
          create(ModificationSchema, {
            modification: {
              case: "create",
              value: {
                entity: anyPack(
                  StompboxCrusherSchema,
                  create(StompboxCrusherSchema, {
                    id: crusher.id,
                    audioInput: {},
                    audioOutput: {},
                    displayName: "Crusher",
                    preGain: 1.1660150289535522,
                    downsamplingFactor: 0.01753758266568184,
                    postGain: 2.3091726303100586,
                    bits: 22,
                    mix: 0.6602628231048584,
                    isActive: true,
                    presetName: "",
                  }),
                ),
              },
            },
          }),
        ])
      })

      it<TestContext>("should be able to handle nexus locations", (context) => {
        const crusher = context.builder.create("stompboxCrusher", {})
        expect(
          context.builder.create("desktopAudioCable", {
            fromSocket: crusher.fields.audioOutput.location,
            toSocket: crusher.fields.audioInput.location,
          }),
        ).toBeDefined()
      })

      it<TestContext>("should have correct target type for set nexus location", (context) => {
        const crusher = context.builder.create("stompboxCrusher", {})
        expect(
          context.builder.create("desktopAudioCable", {
            fromSocket: crusher.fields.audioOutput.location,
            toSocket: crusher.fields.audioInput.location,
          }).fields.fromSocket.value.entityType,
        ).toBe("stompboxCrusher")
      })
    })

    describe("createDeviceFromPreset", () => {
      it<TestContext>("should create an entity of the preset's type and stamp its preset name", (ctx) => {
        const presetName = "presets/test-crusher"
        const target = createDefaultEntityMessage("stompboxCrusher")
        target.preGain = 0.25
        target.bits = 4

        const preset: NexusPreset<"stompboxCrusher"> = {
          meta: create(PresetSchema, { name: presetName }),
          data: create(docpreset.PresetSchema, {
            target: packedEntity("stompboxCrusher", target),
            relatives: [],
          }),
          entityType: "stompboxCrusher",
          _presetName: presetName,
        }

        const device = ctx.builder.createDeviceFromPreset(preset)

        expect(device.entityType).toBe("stompboxCrusher")
        expect(device.fields.preGain.value).toBeCloseTo(0.25)
        expect(device.fields.bits.value).toBe(4)
        expect(device.fields.presetName.value).toBe(presetName)

        // first modification is the create, rest are the preset application updates
        const [firstMod, ...rest] = ctx.appliedModifications
        expect(firstMod?.modification.case).toBe("create")
        expect(rest.length).toBeGreaterThan(0)
      })
    })

    describe("createDeviceFromPlugin", () => {
      const vocoder = {
        displayName: "Vocoder",
        assetName: "pluginAssets/vocoder",
        defaultParameters: () => {
          const values = Array.from(
            { length: FMX_PARAMETER_SLOT_COUNT },
            () => 0,
          ) as number[] & { length: typeof FMX_PARAMETER_SLOT_COUNT }
          values[0] = 0.25
          values[7] = 0.5
          return values
        },
      }

      it<TestContext>("should create an fmx device with the plugin's asset, name, and defaults", (ctx) => {
        const device = ctx.builder.createDeviceFromPlugin(vocoder)
        expect(device.entityType).toBe("fmxDevice")
        expect(device.fields.pluginAssetName.value).toBe("pluginAssets/vocoder")
        expect(device.fields.displayName.value).toBe("Vocoder")
        expect(device.fields.parameters.array[0].value).toBe(0.25)
        expect(device.fields.parameters.array[7].value).toBe(0.5)
        expect(device.fields.parameters.array[1].value).toBe(0)
      })

      it<TestContext>("should apply overrides", (ctx) => {
        const device = ctx.builder.createDeviceFromPlugin(vocoder, {
          displayName: "Robot voice",
          positionX: 100,
        })
        expect(device.fields.displayName.value).toBe("Robot voice")
        expect(device.fields.positionX.value).toBe(100)
        expect(device.fields.pluginAssetName.value).toBe("pluginAssets/vocoder")
      })

      it<TestContext>("should shorten long plugin names", (ctx) => {
        const device = ctx.builder.createDeviceFromPlugin({
          ...vocoder,
          displayName: "x".repeat(300),
        })
        expect(device.fields.displayName.value).toHaveLength(100)
      })

      it("should create a device the validator accepts", async () => {
        const nexus = new NexusDocument()
        await nexus.takeTransactions({
          validator: await createWasmNexusValidator(),
        })
        const device = await nexus.modify((t) =>
          t.createDeviceFromPlugin(vocoder),
        )
        expect(
          nexus.queryEntitiesWithoutLock.ofTypes("fmxDevice").getOne()?.id,
        ).toBe(device.id)
      })
    })

    describe("clone", () => {
      it("should create the correct modifications", () => {})
    })
    describe("cloneLinked", () => {
      it("should create the correct modifications", () => {})
    })
    describe("update", () => {
      it("should create the correct modifications", () => {})
    })
    describe("tryUpdate", () => {
      it("should create the correct modifications", () => {})
      it("should propagate the error", () => {})
    })
    describe("remove", () => {
      it("should create the correct modifications", () => {})
    })
    describe("removeWithDependencies", () => {
      it("should create the correct modifications", () => {})
    })

    describe("insertSample", () => {
      it<TestContext>("creates audioDevice + mixerChannel + cable + audioTrack + sample + automation + region with no options", (ctx) => {
        const region = ctx.builder.insertSample({
          name: "samples/test-loop",
          durationSeconds: 2,
          bpm: 120,
        })

        const creates = ctx.appliedModifications
          .map(extractCreate)
          .filter((c): c is NonNullable<typeof c> => c !== undefined)
        expect(creates.map((c) => c.entityType)).toEqual([
          "audioDevice",
          "audioTrack",
          "mixerChannel",
          "desktopAudioCable",
          "sample",
          "automationCollection",
          "automationEvent",
          "automationEvent",
          "audioRegion",
        ])
        expect(region.entityType).toBe("audioRegion")
        expect(region.id).toBe(creates[creates.length - 1]?.entityId)
      })

      it<TestContext>("reuses an existing audioTrack via attachTo and skips device + track creation", (ctx) => {
        const audioDevice = ctx.builder.create("audioDevice", {
          displayName: "Existing",
        })
        const audioTrack = ctx.builder.create("audioTrack", {
          player: audioDevice.location,
          orderAmongTracks: 0,
        })

        ctx.appliedModifications = []

        ctx.builder.insertSample(
          { name: "samples/test-loop", durationSeconds: 2, bpm: 120 },
          { attachTo: audioTrack },
        )

        const creates = ctx.appliedModifications
          .map(extractCreate)
          .filter((c): c is NonNullable<typeof c> => c !== undefined)
        expect(creates.map((c) => c.entityType)).toEqual([
          "sample",
          "automationCollection",
          "automationEvent",
          "automationEvent",
          "audioRegion",
        ])
      })
    })
  })

  const extractCreate = (
    mod: Modification,
  ): { entityType: string; entityId: string } | undefined => {
    if (mod.modification.case !== "create") {
      return undefined
    }

    return {
      entityType: anyEntityToTypeKey(mod.modification.value.entity) ?? throw_(),
      entityId: mustUnpackEntity(mod.modification.value.entity).id,
    }
  }
})
