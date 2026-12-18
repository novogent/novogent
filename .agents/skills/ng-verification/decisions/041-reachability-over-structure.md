# ADR-041: Consumer-level verification and evidence boundaries

> Status: Accepted
> Date: 2026-11-28
> Basis: The agent-operated repository ([ADR-040](../../ng-work/decisions/040-agent-operated-repository.md)); reaffirms the root observable-delivery and verification contract.
> Evidence: Source review

## Context

A function can pass unit tests while no router, screen, stream consumer or schedule calls it. The opposite reporting error is treating a generated route tree, a passing typecheck or a fake-model run as proof that a real Hermes, a real model, a simulator or a device completed the operation. Novogent ships one API to web, iOS, Android and desktop clients over a Hermes gateway, so a connection missing on one client or one hop leaves a feature ineffective while every unit test stays green.

## Decision

Verify the real connection from the initiating caller to the owned behavior and its observable result. Keep that evidence separate from declaration checks and installed operation.

- A procedure identifies its router mount and the client that calls it. A stream event identifies its producer in `packages/hermes` or the server and its consumer in `packages/core`. A setting identifies its runtime reader.
- Test at least the relevant consumer edge. A test that calls the final helper directly cannot establish a missing mount or a client that never subscribes.
- Assert literal observable results and meaningful negative cases. Do not replace the behavior under test with a mock that guarantees the expected result.
- Preserve the required proof level. Source review, static checks, fixtures, the development Hermes with the fake model, simulator or device evidence and evidence on a real installation establish different claims ("Name the evidence level").
- Use isolated fixtures for fault injection. Do not discard another contributor's work to restore a test mutation.
- Verify required platform and language variation. One default success on one client, in one theme, in one language does not establish every supported combination ("Done means every platform").
- Keep known omissions explicit until the required behavior and evidence are delivered. A disabled feature is not completion of an enabled-feature request.

## Alternatives and consequences

| Option                            | Benefit                                           | Cost or reason not selected                                   |
| --------------------------------- | ------------------------------------------------- | ------------------------------------------------------------- |
| Consumer-level verification       | Exposes disconnected behavior and scope mistakes. | Requires realistic entry points and controlled failure cases. |
| Helper coverage alone             | Fast and useful for pure reducers and parsers.    | Can remain green when production wiring is absent.            |
| End-to-end tests for every detail | Exercises broad integration.                      | Expensive and poor at isolating every small failure.          |

Use narrow tests for local semantics and broader evidence where the contract crosses a boundary. No single test layer replaces the others.

## Implementation and evidence

The root contract states the same requirement in "Test through the real caller", "Name the evidence level" and the verification table of [AGENTS.md](../../../../AGENTS.md). The reducer test in [packages/core/src/chat.test.ts](../../../../packages/core/src/chat.test.ts) exercises the shared chat logic every client uses. The gateway check is `pnpm hermes:contract` ([contract script](../../../../packages/hermes/scripts/contract.ts)), which runs against the development Hermes with the fake model. Static detectors are the validators registered under `tooling/validate/src/checks`, whose coverage and severity differ and are read in [the validator reference](../references/validators.md).

The source review covered the files named here. No test or contract run is claimed by this record. Neither the reducer test nor the contract script proves unrelated runtime behavior, a real model's answers or any native client.

## Verification

For a changed capability, name the connection whose absence would make the feature ineffective. Confirm that the chosen assertion exposes that absence. Record actual commands, scope, failures and runtime observations without turning available tests into claimed executions.

## Revisit conditions

Revisit evidence selection when the consumer, execution environment or failure mechanism changes. A new proof requirement cannot be removed merely because current tooling cannot measure it.
