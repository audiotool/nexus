import {
  create,
  getOption,
  hasOption,
  ScalarType,
  type DescField,
  type DescFile,
  type DescMessage,
} from "@bufbuild/protobuf"
import type { GenExtension } from "@bufbuild/protobuf/codegenv2"
import type { FieldOptions, MessageOptions } from "@bufbuild/protobuf/wkt"

import * as opt_pb from "../../src/gen/audiotool/document/v1/opt/opt_pb"
import { TargetType } from "../../src/gen/audiotool/document/v1/opt/opt_pb"
import { throw_ } from "../../src/utils/lang.js"
import type { GeneratedFile } from "./file"
import type { NexusFieldOptions } from "./options"

/** Given a DescMessage, returns the NexusType of that message */
export const toTypeName = (message: DescMessage): string => {
  if (
    message.fields.some(
      (field: DescField) => field.name === "id" && field.number === 1,
    )
  ) {
    return `${message.name}`
  } else {
    return `${message.name}`
  }
}

/** Given a DescMessage, returns the OptionsType containing all field options of that message */
export const toOptionsName = (message: DescMessage): string =>
  `${message.name}Options`

/** Given a DescMessage, returns the name of the constructor type */
export const toConstructorName = (message: DescMessage): string =>
  `${message.name}Constructor`

/** The type of a field's value, or of its elements if the field is repeated. */
export type ElementType =
  | { kind: "scalar"; scalar: ScalarType }
  | { kind: "message"; message: DescMessage }

/** protobuf-es models repeated fields as their own field kind ("list"); nexus
 * reasons about the element type and whether the field is repeated separately. */
export const elementType = (field: DescField): ElementType => {
  switch (field.fieldKind) {
    case "scalar":
      return { kind: "scalar", scalar: field.scalar }
    case "message":
      return { kind: "message", message: field.message }
    case "list":
      switch (field.listKind) {
        case "scalar":
          return { kind: "scalar", scalar: field.scalar }
        case "message":
          return { kind: "message", message: field.message }
        case "enum":
          throw new Error(`unsupported list kind ${field.listKind}`)
        default:
          return field satisfies never
      }
    case "enum":
    case "map":
      throw new Error(`unsupported field kind ${field.fieldKind}`)
    default:
      return field satisfies never
  }
}

export const isRepeated = (field: DescField): boolean =>
  field.fieldKind === "list"

/** Given a DescField, returns the type in the NexusType */
export const toFieldType = (field: DescField, file: GeneratedFile): string => {
  // the type of the field. Will be wrapped in `ArrayField` in case the field is repeated
  let innerType: string
  const element = elementType(field)
  switch (element.kind) {
    case "scalar": {
      const tsType = scalarTypeToTsType(element.scalar)
      // use the default type argument if field is mutable, looks a bit cleaner
      const mutabilityModifier = fieldIsImmutable(field) ? "immut" : "mut"
      innerType = `${file.import("PrimitiveField", false)}<${tsType}, "${mutabilityModifier}">`
      break
    }

    case "message": {
      if (element.message.name === "Pointer") {
        const mutabilityModifier = fieldIsImmutable(field) ? "immut" : "mut"
        innerType = `${file.import("PrimitiveField", false)}<${file.import(
          "NexusLocation",
          false,
        )}, "${mutabilityModifier}">`
      } else {
        innerType = `${file.import("NexusObject", false)}<${file.import(
          toTypeName(element.message),
          true,
          toNexusGeneratedFilePath(element.message),
        )}>`
      }
      break
    }

    default:
      return element satisfies never
  }

  if (isRepeated(field)) {
    const options =
      getFieldOptions(field).list ??
      throw_("repeated fields must have list option")

    return `${file.import("ArrayField", false)}<${innerType}, ${options.length}>`
  }
  return innerType
}

/** Returns the option `option` set on `desc`, or undefined if it isn't set. */
export const findOptions = <Value>(
  desc: DescField | DescMessage,
  option:
    GenExtension<FieldOptions, Value> | GenExtension<MessageOptions, Value>,
): Value | undefined =>
  hasOption(desc, option) ? (getOption(desc, option) as Value) : undefined

export const getFieldOptions = (field: DescField): NexusFieldOptions => {
  const result: NexusFieldOptions = {}
  // value options - pointer, bool, number
  const element = elementType(field)
  switch (element.kind) {
    case "message": {
      if (element.message.name === "Pointer") {
        const pointerOpts =
          findOptions(field, opt_pb.pointer) ??
          throw_(
            `couldn't find pointer options in pointer field: ${field.name}`,
          )
        result["pointer"] = {
          target: TargetType[pointerOpts.target] as keyof typeof TargetType,
          required: pointerOpts.required,
        }
      }
      break
    }
    case "scalar": {
      switch (element.scalar) {
        case ScalarType.BOOL: {
          result["bool"] =
            findOptions(field, opt_pb.bool) ?? create(opt_pb.BoolSchema)
          break
        }
        case ScalarType.FLOAT:
          result["float"] =
            findOptions(field, opt_pb.float) ?? create(opt_pb.FloatSchema)

          if (result["float"] !== undefined) {
            if (result["float"].range !== undefined) {
              // round range.min and range.max to 7 decimal digits
              result["float"].range.min = Math.fround(result["float"].range.min)
              result["float"].range.max = Math.fround(result["float"].range.max)
            }
          }

          break
        case ScalarType.INT32:
          result["int32"] =
            findOptions(field, opt_pb.int32) ?? create(opt_pb.Int32Schema)
          break
        case ScalarType.UINT32:
          result["uint32"] =
            findOptions(field, opt_pb.uint32) ?? create(opt_pb.UInt32Schema)
          break
        case ScalarType.STRING:
          result["string"] =
            findOptions(field, opt_pb.string$) ?? create(opt_pb.StringSchema)
          break
      }
    }
  }

  // target options
  {
    const fieldOptions = findOptions(field, opt_pb.field)
    if (fieldOptions !== undefined) {
      result["target"] = {
        is: fieldOptions.is.map(
          (type) => TargetType[type] as keyof typeof TargetType,
        ),
      }
      result.immutable = fieldOptions.immutable
    }
  }

  // list options
  {
    if (isRepeated(field)) {
      let listOpts = findOptions(field, opt_pb.list)
      if (listOpts === undefined) {
        listOpts = create(opt_pb.ListOptionsSchema)
      }

      result["list"] = {
        length: listOpts.length,
        elementIs: listOpts.elementIs.map(
          (type) => TargetType[type] as keyof typeof TargetType,
        ),
      }
    }
  }

  return result
}

/** Given a DescFile, returns the name of the generated file, minus the _pb (or other) extension */
export const toFileName = (file: DescFile): string => {
  const name: string = file.name
  return name.substring(name.lastIndexOf("/") + 1)
}

/** Returns true if the message is an entity */
export const isEntity = (message: DescMessage): boolean =>
  message.fields.some((f) => f.name === "id" && f.number == 1)

/** Given a ScalarType, returns the typescript type */
export const scalarTypeToTsType = (
  type: ScalarType,
): "number" | "string" | "boolean" | "Uint8Array" | "bigint" => {
  switch (type) {
    case ScalarType.INT32:
    case ScalarType.UINT32:
    case ScalarType.FIXED32:
    case ScalarType.SFIXED32:
    case ScalarType.FLOAT:
    case ScalarType.DOUBLE:
    case ScalarType.SINT32:
      return "number"
    case ScalarType.INT64:
    case ScalarType.UINT64:
    case ScalarType.SINT64:
    case ScalarType.FIXED64:
    case ScalarType.SFIXED64:
      return "bigint"
    case ScalarType.STRING:
      return "string"
    case ScalarType.BOOL:
      return "boolean"
    case ScalarType.BYTES:
      return "Uint8Array"
    default:
      throw new Error(`${type} unhandled`)
  }
}

export const formatComments = (
  com: { leading?: string },
  preamble?: string,
  epilog?: string,
): string => {
  if (
    (com.leading === "" || com.leading === undefined) &&
    preamble === undefined
  ) {
    return ""
  }
  const comment =
    (preamble ? `${preamble}\n\n` : "") +
    com.leading +
    (epilog ? `\n\n${epilog}` : "")
  return `/**\n * ${comment.split("\n").join("\n * ")}*/`.replace("* */", "*/")
}

export const fieldIsImmutable = (field: DescField): boolean =>
  getFieldOptions(field).immutable ?? false

export const typeNameToEntityName = (typeName: string): string => {
  const entityName =
    typeName.split(".").at(-1) ?? throw_(`invalid type name ${typeName}`)
  return entityName.charAt(0).toLowerCase() + entityName.slice(1)
}

export const toNexusGeneratedFilePath = (msg: DescMessage): string =>
  `@gen/${msg.file.name.replace(/^audiotool\//, "")}_nexus`

export const toProtoGeneratedFilePath = (msg: DescMessage): string =>
  `@gen/${msg.file.name.replace(/^audiotool\//, "")}_pb`
