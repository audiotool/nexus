import { clone } from "@bufbuild/protobuf"
import type { WasmDocumentState } from "@document/backend/create-wasm-document-state"
import {
  TransactionSchema,
  type Transaction,
} from "@gen/document/v1/document_service_pb"

export class MockNexusDocumentState implements WasmDocumentState {
  applyTransaction(t: Transaction): string | Transaction {
    return clone(TransactionSchema, t)
  }
  terminate(): void {
    // do nothing
  }
}
