# V1 → v2: explicit draft migration, not receipt re-signing

V2 repairs support propagation, formal subject binding, current selection and resource behavior. It intentionally changes the schema, fingerprint algorithm and Python API. The old checker is not a compatibility route for claiming v2 completion.

1. Preserve the original v1 bundle, receipt logs and validator/version identity in a read-only review archive outside discovered skill roots. Record its hash. Do not overwrite it or strip failed/history records from the archive.
2. Create a separate v2 draft with `schema_version: 2` and `fingerprint_algorithm: claim-dag-sha256-v2`.
3. Classify every dependency. A plain v1 ID does not tell us whether it was necessary support, attributed background or an explicit conditional assumption. When uncertain, use necessary and keep completion blocked; do not guess background to make validation green.
4. Preserve exact statements, source identities, assumptions and actual gaps. Do not treat absent independent review as performed. Keep migration provenance in history, including the immutable old bundle path/hash and discarded-field decisions.
5. Do not copy executed v1 receipts into v2 as if they match the new claim/subject fingerprint. Keep them in the archive. New receipt records need an actual scoped revalidation; a hash calculation is not a new argument/formal review. A historical record may be described in notes without asserting a current v2 pass.
6. Demote v1 `proved` or `formally_checked` records to `proof_gap`/conditional/report language as appropriate until v2 requirements are met. Add an explicit revalidation obligation. Preserve the original intended claim so demotion does not erase the research question.
7. V1 formal addresses lack v2 artifact digests/policy binding. Retain those addresses in the old archive; omit the incomplete v2 formal subject until exact target, solution, closure, toolchain and configuration identities are known. Never fill with dummy hashes outside labeled synthetic tests.
8. Use `validate_records` for an explicitly labeled shape/support review, then `validate_bundle(data, Path(...))` or the CLI for receipt-file checks. Inspect warnings and next obligations, not just exit 0.
9. Reconcile manuscript claim IDs and wording after migration; the old draft may contain stronger language than the new evidence permits. Read it back before delivery.

The record API now returns a `ValidationResult`, not an errors/warnings tuple. `validate_bundle` has no default evidence root. `validate_records` is the intentional no-I/O alternative and reports that scope. The CLI retains `scope: structural_consistency_only` plus explicit evidence mode/support fields; it rejects v1 inputs with a migration diagnostic.

## Package/runtime migration is separate

Distribute three siblings (`_research`, `create-paper`, `math-research`) together. Do not assume a copied skill directory activates it, or that another host understands Twin-Sparrow's top-level version metadata. Test exact root/realpath resolution. Back up active user packages outside all scanned roots, preserve private environment files without printing/copying them into distributable packages, and retain a reversible receipt of changed links.

Candidate test success is not authorization for paid calls, source-controlled execution, service restarts, independent-review claims or publication. Behavioral/human acceptance remains separate from structural repair.
