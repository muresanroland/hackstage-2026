import CoreNFC

/// Reads a tag in the system's NFC sheet and posts its statuette id to POST /api/scan.
/// Returns nil when the read was cancelled or failed; throws RouteError.unknownStatuette when the tag is not a festival statuette.
@MainActor
func scanStatuette(_ store: AttendeeStore) async throws -> MyStatuette? {
    guard let message = await TagReader().read() else { return nil }
    guard let statuetteId = statuetteId(in: message) else { throw RouteError.unknownStatuette }
    return try await store.scan(statuetteId).statuette
}

/// The statuette id: the text of the tag's first NDEF Text record.
func statuetteId(in message: NFCNDEFMessage) -> String? {
    message.records.lazy.compactMap { $0.wellKnownTypeTextPayload().0 }.first
}

/// One in-app NFCNDEFReaderSession that returns the first NDEF message it reads, or nil when it ends without one.
private final class TagReader: NSObject, NFCNDEFReaderSessionDelegate {
    private var session: NFCNDEFReaderSession?
    private var continuation: CheckedContinuation<NFCNDEFMessage?, Never>?

    @MainActor
    func read() async -> NFCNDEFMessage? {
        await withCheckedContinuation { continuation in
            self.continuation = continuation
            session = NFCNDEFReaderSession(delegate: self, queue: .main, invalidateAfterFirstRead: true)
            session?.alertMessage = "Hold your iPhone near the statuette."
            session?.begin()
        }
    }

    func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage]) {
        finish(messages.first)
    }

    /// Called when the user cancels, on a timeout or an error, and also right after a read.
    func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: Error) {
        finish(nil)
        self.session = nil
    }

    private func finish(_ message: NFCNDEFMessage?) {
        continuation?.resume(returning: message)
        continuation = nil
    }
}
