import {
  create,
  type DescField,
  type DescMessage,
  type Message,
  type MessageInitShape,
} from "@bufbuild/protobuf"
import type {
  EntityConstructorType,
  EntityMessage,
  EntityTypeKey,
} from "@document/entity-utils"
import { EmptySchema } from "@gen/document/v1/empty_pb"
import { PointerSchema } from "@gen/document/v1/pointer_pb"
import { entityMessageTypes } from "@gen/document/v1/utils/types"

import { assert, throw_ } from "@utils/lang"
import { _getSchemaLocatorDetails } from "../schema/get-schema-details-from-locator"
import type { _SchemaLocator } from "../schema/schema-locator"
import { entityDefaultsMap } from "./defaults"
import type { Defaults } from "./defaults/default-type"
import { fieldMessage, isRepeatedField } from "@document/schema/desc-field"

/** Generates a proto-message for an entity filled with the default values defined in
 * `entityDefaultsMap`, the `id` field assigned a new uuid, and all submessages initialized.
 */
export const createDefaultEntityMessage = <T extends EntityTypeKey>(
  name: T,
): EntityMessage<T> => {
  const defaults = entityDefaultsMap[name]
  if (defaults === undefined) {
    throw new Error(`No defaults found for entity type ${name}`)
  }
  return createDefaultMessage(
    name as _SchemaLocator,
    entityMessageTypes[name],
    defaults,
  ) as EntityMessage<T>
}

/** Constructs a proto message that contains all the default values specified by the
 * passed `defaults` object. Will always create submessages.
 *
 * Attempts were made to properly type this using `EntityMessageTypes`, without success - please
 * do it if you can!
 */
const createDefaultMessage = (
  schemaPath: _SchemaLocator,
  schema: DescMessage,
  defaults: Defaults<EntityConstructorType>,
): Message =>
  create(
    schema,
    Object.fromEntries(
      schema.fields.map((field) => {
        if (field.name === "id" && field.number === 1) {
          return ["id", crypto.randomUUID()]
        }
        return [
          field.localName,
          getDefaultFieldValue(
            `${schemaPath}:${field.number}` as _SchemaLocator,
            field,
            defaults,
          ),
        ]
      }),
    ) as MessageInitShape<DescMessage>,
  )

/** Returns the default value of a field as specified by the defaults map.
 * Will always create submessages. Falls back to proto defaults only for `Empty` /
 * `Pointer` messages which don't carry any value.
 */
const getDefaultFieldValue = (
  path: _SchemaLocator,
  field: DescField,
  defaults: Defaults<EntityConstructorType>,
): unknown => {
  const details = _getSchemaLocatorDetails(path)
  const message = fieldMessage(field)

  switch (details.type) {
    case "object": {
      assert(message !== undefined, "field is not a message")
      // the defaults object never contains values for `empty`
      // fields (since they don't contain value), so we can stop here
      if (message === EmptySchema) {
        return {}
      }
      if (message === PointerSchema) {
        return create(PointerSchema)
      }
      // When handling array element defaults (the field is repeated),
      // `defaults` is already the element's defaults object.
      // For regular nested objects, we need to access defaults[field.localName].
      const nestedDefaults = isRepeatedField(field)
        ? defaults
        : defaults?.[field.localName as keyof typeof defaults]
      return createDefaultMessage(
        path,
        message,
        nestedDefaults ??
          throw_(`No default value for field ${field.localName}`),
      )
    }
    case "array": {
      assert(isRepeatedField(field), "field is not repeated")
      return new Array(details.length).fill(undefined).map((_, i) => {
        if (message === EmptySchema) {
          return {}
        }
        return getDefaultFieldValue(
          `${path}:[]` as _SchemaLocator,
          field,
          defaults?.[field.localName as keyof typeof defaults]?.[i] ??
            throw_(`No default value for field ${field.localName}[${i}]`),
        )
      })
    }
    case "primitive": {
      if (message === PointerSchema) {
        return create(PointerSchema)
      }
      if (typeof defaults !== "object") {
        return defaults
      }
      return (
        defaults[field.localName as keyof typeof defaults] ??
        throw_(`No default value for field ${field.localName}`)
      )
    }
  }
}
