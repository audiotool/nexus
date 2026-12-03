/** Validates all modification using the go wasm.
 *
 * If no argument is passed, it will create a new {@link WasmDocumentVerifier} internally.
 * This assumes the wasm state has been initialized, otherwise it will throw an error.
 */

import {
  type Modification,
  TransactionSchema,
} from "@gen/document/v1/document_service_pb"
import { getWasmDocumentState } from "../create-wasm-document-state"
import type { NexusValidator } from "../validator"
import { create, isMessage } from "@bufbuild/protobuf"
export const createWasmNexusValidator = async (): Promise<NexusValidator> => {
  const state = await getWasmDocumentState()
  return {
    validate: (modifications: readonly Modification[]): string | undefined => {
      const ret = state.applyTransaction(
        create(TransactionSchema, { modifications: [...modifications] }),
      )
      if (isMessage(ret, TransactionSchema)) {
        return undefined
      }
      return ret
    },
    terminate: () => {
      state.terminate()
    },
  }
}
