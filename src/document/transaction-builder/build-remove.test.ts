import { create } from "@bufbuild/protobuf"
import {
  DeleteSchema,
  ModificationSchema,
} from "@gen/document/v1/document_service_pb"
import { describe, expect, it } from "vitest"
import { buildModificationForRemove } from "./build-remove"

describe("test build remove modification", () => {
  it("should build the correct remove modification", () => {
    const id = crypto.randomUUID()
    const modif = buildModificationForRemove(id)
    expect(modif).toMatchObject(
      create(ModificationSchema, {
        modification: {
          case: "delete",
          value: create(DeleteSchema, {
            entityId: id,
          }),
        },
      }),
    )
  })
})
