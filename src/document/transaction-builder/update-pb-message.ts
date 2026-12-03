import { create, type DescField, type DescMessage } from "@bufbuild/protobuf"
import {
  entityMessageSchema,
  type EntityConstructorType,
  type EntityMessage,
} from "@document/entity-utils"
import { PointerSchema } from "@gen/document/v1/pointer_pb"
import { assert } from "@utils/lang"
import type { NexusLocation } from "../location"
import { fieldMessage, isRepeatedField } from "../schema/desc-field"

/** Given an entity message and an object of type constructor type, applies the constructor
 * type's fields to the entity message, in place.
 */
export const updateEntityMessageWithConstructor = (
  msg: EntityMessage,
  args: EntityConstructorType, // unknown for simplicity, but actually a constructor type
) => {
  updateProtoMessage(entityMessageSchema(msg), msg, args)
}

/**
 * Updates a proto message with constructor parameters. See usage for examples.
 */
export const updateProtoMessage = (
  schema: DescMessage,
  msg: object,
  args: { [i: string]: unknown },
) => {
  schema.fields.forEach((field) => {
    // if the field doesn't have an overwriting arg, skip it
    if (!(field.localName in args) || args[field.localName] === undefined) {
      return
    }
    // cast the message to a map of strings to unkown elements which we might overwrite with elements
    // from `args`
    const fieldMap = msg as unknown as { [i: string]: unknown }

    if (!isRepeatedField(field)) {
      fieldMap[field.localName] = toFieldValue(
        field,
        fieldMap[field.localName],
        args[field.localName],
      )
      return
    }

    // if the field is repeated, both the argument to overwrite and the field value must be arrays
    const argArr = args[field.localName] as unknown[]
    const msgArr = fieldMap[field.localName] as unknown[]

    // we're only checking if argArr is an array, since if msgArr isn't an array, the FieldInfo must be incorrect
    assert(
      Array.isArray(argArr),
      `tried overriding repeated field ${field.localName} of message ${
        schema.typeName
      } with non-array field`,
    )

    // check that the lengths of the arrays are the same
    assert(
      argArr.length === msgArr.length,
      `tried overriding repeated field ${field.localName} with array of different length`,
    )

    // and overwrite each element
    argArr.forEach((val, i) => {
      msgArr[i] = toFieldValue(field, msgArr[i], val)
    })
    return
  })
}
/**
 * Takes a field descriptor, the current field value, and the new value which should
 * replace currentVal, and returns the new value with which we can replace currentValue.
 */
const toFieldValue = (
  field: DescField,
  currentVal: unknown,
  newVal: unknown,
): unknown => {
  const message = fieldMessage(field)
  if (message === undefined) {
    return newVal
  }
  if (message === PointerSchema) {
    const loc = newVal as NexusLocation
    return create(PointerSchema, {
      fieldIndex: loc.fieldIndex.slice(),
      entityId: loc.entityId,
    })
  }
  updateProtoMessage(
    message,
    currentVal as object,
    newVal as { [i: string]: unknown },
  )
  return currentVal
}
