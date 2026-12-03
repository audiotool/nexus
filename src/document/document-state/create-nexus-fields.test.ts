import { create } from "@bufbuild/protobuf"
import type { EntityTypeKey } from "@document/entity-utils"
import { DesktopAudioCableSchema } from "@gen/document/v1/entity/desktop_audio_cable/v1/desktop_audio_cable_pb"
import { TinyGainSchema } from "@gen/document/v1/entity/tiny_gain/v1/tiny_gain_pb"
import { throw_ } from "@utils/lang"
import { describe, expect, it } from "vitest"
import type { NexusEntity } from "../entity"
import { NexusLocation } from "../location"
import { createNexusFields } from "./create-nexus-fields"

describe("create nexus fields", () => {
  it("should let fields be created with uninitialized empty fields", () => {
    expect(() =>
      createNexusFields({
        getEntityType: () => throw_("shouldn't happen"),
        entityType: "tinyGain",
        schema: TinyGainSchema,
        message: create(TinyGainSchema, {}),
        location: new NexusLocation("id", "tinyGain", []),
      }),
    ).not.toThrow()
  })

  it("should initialize pointer fields correctly", () => {
    const fields = createNexusFields({
      getEntityType: () => "expected-type" as EntityTypeKey,
      entityType: "desktopAudioCable",
      schema: DesktopAudioCableSchema,
      message: create(DesktopAudioCableSchema, {
        fromSocket: {
          entityId: "foo",
          fieldIndex: [1, 2, 3],
        },
        toSocket: {
          entityId: "bar",
          fieldIndex: [4, 5, 6],
        },
      }),
      location: new NexusLocation("id", "desktopAudioCable", []),
    }) as NexusEntity<"desktopAudioCable">["fields"]

    expect(fields.fromSocket.value.entityType).toBe("expected-type")
  })

  it("should initialize empty pointer fields correctly", () => {
    const fields = createNexusFields({
      getEntityType: () => "expected-type" as EntityTypeKey,
      entityType: "desktopAudioCable",
      schema: DesktopAudioCableSchema,
      message: create(DesktopAudioCableSchema, {
        fromSocket: {
          entityId: "foo",
        },
        toSocket: {},
      }),
      location: new NexusLocation("id", "desktopAudioCable", []),
    }) as NexusEntity<"desktopAudioCable">["fields"]

    expect(fields.toSocket.value).toMatchObject(new NexusLocation())
  })
})
