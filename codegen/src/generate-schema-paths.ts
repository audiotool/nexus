import type { DescMessage } from "@bufbuild/protobuf"
import type { GeneratedFile } from "./file"
import { messageIsEntity } from "./ts-generator"
import { elementType, isRepeated } from "./utils"

export const generateSchemaPaths = (
  file: GeneratedFile,
  messages: DescMessage[],
  entityNames: Map<string, string>,
): void => {
  file.print("")
  file.print("/** @internal\n Array type, Arr<0 | 1> expands to [0] | [1] */")
  file.print("export type Arr<N extends number> = `[${N}]`")
  file.print("")
  file.print(
    `/** Submessage type. Use like: Submessage<"foo", SubmessageType> to get fields "foo", "foo/x" etc */`,
  )
  file.print(
    "/** @internal */",
    "export type Submessage<Name extends string, Subtypes extends string> = Name | `${Name}/${Subtypes}`\n\n",
  )

  messages = messages.filter(
    (message) => !["Empty", "Pointer"].includes(message.name),
  )

  file.print(
    messages
      .map((message) => {
        let fields: string

        if (message.fields.length === 0) {
          fields = `""`
        } else {
          fields = message.fields
            .filter(
              (field) =>
                !(
                  messageIsEntity(message) &&
                  field.name === "id" &&
                  field.number === 1
                ),
            )
            .map((field) => {
              const fieldName = `"${field.localName}"`
              const element = elementType(field)
              if (
                element.kind === "message" &&
                !["Empty", "Pointer"].includes(element.message.name)
              ) {
                const messageTypeName = toPathTypeName(element.message)
                if (isRepeated(field)) {
                  return `Submessage<${fieldName}, Submessage<Arr<number>, ${messageTypeName}>>`
                } else {
                  return `Submessage<${fieldName}, ${messageTypeName}>`
                }
              }
              if (isRepeated(field)) {
                const fieldNumbers = [...Array(5).keys()]
                  .map((i) => `${i}`)
                  .join(" | ")
                return `Submessage<${fieldName}, Arr<${fieldNumbers}>>`
              }
              return fieldName
            })
            .join("\n    | ")
        }
        return `/** @internal */\nexport type ${toPathTypeName(message)} = ${fields === "" ? "never" : fields}`
      })
      .join("\n\n"),
  )
  file.print(`\n\n /** This is a generated type that is a subset of \`string\` that represents a path
 * to a field in the schema.
 *
 * Examples:
 * \`\`\`ts
 * import { SchemaPath } from "@audiotool/nexus/utils"
 *
 * "/desktopAudioCable" satisfies SchemaPath
 * "/desktopAudioCable/audioInput" satisfies SchemaPath
 * "/heisenberg/pitchEnvelope/releaseBendFactor" satisfies SchemaPath
 * "/heisenberg/operators/0/pitchEnvelope/releaseBendFactor" satisfies SchemaPath
 * \`\`\`
 *
 * Converter functions:
 * * {@link document.schemaLocationToSchemaPath}
 * * {@link document.schemaPathToSchemaLocation}
 */\n`)
  file.print(`export type SchemaPath = \`/$\{${messages
    .filter((msg) => messageIsEntity(msg))
    .map(
      (msg) =>
        `Submessage<"${entityNames.get(msg.typeName) ?? msg.name}", ${toPathTypeName(msg)}>`,
    )
    .join(" | \n")}
  }\``)

  file.write()
}

const toPathTypeName = (message: DescMessage): string => `${message.name}Path`
