export function hasSubmittedDocuments(status: string) {
  return status === 'documents_received' || status === 'partially_received'
}
