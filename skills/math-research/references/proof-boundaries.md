# Proof review and formal correspondence

## Static reasoning

Write the exact statement. Record domain/quantifiers, regularity, dimensional/finite/asymptotic assumptions and excluded stronger readings. Trace each lemma to inspected support or an explicit gap. Counterexamples and failed attacks stay attached to the owning statement. Rejected attempts are evidence about a strategy, not automatically a refutation of the theorem.

A source proof can be read completely while its correctness remains unverified. A numeric check or symbolic simplification is a bounded computation, not a general proof. A conjecture or proposed lemma remains labeled even in a well-typeset theorem environment.

## Roles

- **Challenge/target:** the intended formal statement, possibly with a placeholder.
- **Solution:** the candidate proof/declaration submitted for that target.
- **Dependencies:** transitive definitions, lemmas, axioms and environment.
- **Checker/configuration:** what comparison/check actually ran, with permitted policy and enabled tools.

Never scan challenge placeholders as if they were completed solution proofs. Never inspect only the solution entry point and claim all imports are axiom-clean. `sorryAx` or an unpermitted dependency axiom prevents completion under that policy. Approved standard axioms and extra assumptions must be named, not concealed by the word 'verified'.

## Correspondence questions

1. Are the formal objects/definitions the intended mathematical objects?
2. Are universality/existence, domains, constants and quantifiers unchanged?
3. Is a source's pointwise assumption being replaced by a stronger uniform premise?
4. Did the conclusion become weaker, conditional or merely an encoding tautology?
5. Does the formalization cover the headline result or only a supporting lemma?
6. Which claimed consequences still lack a reviewed dependency chain?

Hash agreement establishes declared artifact identity, not semantic answers to these questions or authenticity of the declaration. V2 stores exact target, solution, dependency-closure, toolchain and configuration digests plus axiom/checker policy in one formal subject. Formal-build, comparator and correspondence receipts must bind to that same subject. The intended challenge must be reviewed in a trusted context; a challenge copied from the same untrusted source is not automatically faithful.

Independent formal build, comparator, correspondence, mathematical argument and novelty records are not one confidence ladder. Current support is also distinct from content identity: an explicitly failed necessary review revokes dependent completion even when the statement hash is unchanged. Historical failures stay in the record when a new reviewed outcome supersedes them.

## Execution and review

No commands or proof tool installs are supplied as automatic actions. Obtain scope/authorization; isolate untrusted builds; pin and bound selected modules/dependencies; record logs, versions, environment, configuration and limitations. Disabled optional checkers stay 'not run'. Missing resources or reviewer access keeps the corresponding dimension unresolved.

Author self-review is weaker than an independent qualified review and must be labeled. A structural receipt validator cannot authenticate evidence, establish independence, prove the theorem or enforce an OS sandbox. Human/semantic review remains part of the boundary.
