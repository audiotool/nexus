import type { DescField, DescMessage, ScalarType } from "@bufbuild/protobuf"

// Nexus reasons about a repeated field as its element type plus a "repeated"
// flag, while protobuf-es models repeated fields as their own field kind
// ("list"). These helpers look through that difference.

/** Returns true if the field is a repeated field. */
export const isRepeatedField = (field: DescField): boolean =>
  field.fieldKind === "list"

/** Returns the message type of a message field or of a repeated message field,
 * undefined for any other field. */
export const fieldMessage = (field: DescField): DescMessage | undefined => {
  switch (field.fieldKind) {
    case "message":
      return field.message
    case "list":
      return field.listKind === "message" ? field.message : undefined
    case "scalar":
    case "enum":
    case "map":
      return undefined
    default:
      return field satisfies never
  }
}

/** Returns the scalar type of a scalar field or of a repeated scalar field,
 * undefined for any other field. */
export const fieldScalar = (field: DescField): ScalarType | undefined => {
  switch (field.fieldKind) {
    case "scalar":
      return field.scalar
    case "list":
      return field.listKind === "scalar" ? field.scalar : undefined
    case "message":
    case "enum":
    case "map":
      return undefined
    default:
      return field satisfies never
  }
}
