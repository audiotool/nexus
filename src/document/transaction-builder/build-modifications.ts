import { clone, create, isMessage } from "@bufbuild/protobuf"
import { AnySchema, type Any } from "@bufbuild/protobuf/wkt"
import { packEntity, type EntityMessage } from "@document/entity-utils"
import type { Modification, Update } from "@gen/document/v1/document_service_pb"
import { ModificationSchema } from "@gen/document/v1/document_service_pb"
import type { NexusLocation } from "../location"

/** utility function to create a `Create` modification message */
export const buildCreateModification = (
  entity: EntityMessage | Any,
): Modification =>
  clone(
    ModificationSchema,
    create(ModificationSchema, {
      modification: {
        case: "create",
        value: {
          entity: isMessage(entity, AnySchema) ? entity : packEntity(entity),
        },
      },
    }),
  )

/** utility function to create an `Update` modification message */
export const buildUpdateModification = <T extends Update["value"]>(
  location: NexusLocation,
  case_: T["case"],
  value: T["value"],
): Modification =>
  clone(
    ModificationSchema,
    create(ModificationSchema, {
      modification: {
        case: "update",
        value: {
          field: location.toPointerMessage(),
          value: {
            case: case_,
            value,
          } as Update["value"],
        },
      },
    }),
  )

/** utility function to create an `Delete` modification message */
export const buildDeleteModification = (entityId: string): Modification =>
  clone(
    ModificationSchema,
    create(ModificationSchema, {
      modification: {
        case: "delete",
        value: { entityId },
      },
    }),
  )
