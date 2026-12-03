import {
  type Modification,
  type Transaction,
  TransactionSchema,
} from "@gen/document/v1/document_service_pb"
import type { TransactionBuilder } from "."
import { nexusDocumentState } from "../document-state/state"
import { EntityQuery } from "../query/entity"
import { transactionBuilder } from "./builder"
import { create } from "@bufbuild/protobuf"

/** This is a utility for writing tests that need transactions.
 *
 * Creates a transaction builder, and collects all modifications that are applied to it.
 */
export const collectingTransactionBuilder = (): {
  t: TransactionBuilder
  /** wraps the modifications in a transaction */
  getTransaction: () => Transaction
  modifications: Modification[]
} => {
  const modifications: Modification[] = []
  const documentState = nexusDocumentState()
  const query = new EntityQuery({ documentState: documentState })
  const builder = transactionBuilder({
    query,

    applyModifications: (mods) => {
      for (const mod of mods) {
        modifications.push(mod)
        documentState.applyModification(mod)
      }
    },
  })
  return {
    t: builder,
    modifications,
    getTransaction: () => create(TransactionSchema, { modifications }),
  }
}

/** If you really only need the transaction builder, use this. */
export const onlyTransactionBuilder = (): TransactionBuilder => {
  const documentState = nexusDocumentState()
  const query = new EntityQuery({ documentState: documentState })
  const builder = transactionBuilder({
    query,

    applyModifications: (mods) => {
      mods.forEach((mod) => documentState.applyModification(mod))
    },
  })
  return builder
}
