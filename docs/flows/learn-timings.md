# Learn timings

_Step 3 of 8 in the [reading order](../README.md#reading-order)._

`test-shards learn` adds up test durations per class from test reports and writes a timings file for `plan`.

## When it runs

After the shard jobs of a run, on their reports; or locally on the reports of one full run.

## Flow

```mermaid
sequenceDiagram
    participant S as Shard jobs
    participant L as Learn job
    participant R as Repository
    S->>S: dotnet test writes a report per shard
    S->>L: reports as artifacts
    L->>L: test-shards learn reports --previous timings
    L->>R: updated timings (commit or pull request)
    R->>S: next run plans with them
```

## Reports it reads

| Format | Written by | What is read |
| --- | --- | --- |
| JUnit XML | `--report-xunit-junit` (xUnit v3 on MTP), `JunitXml.TestLogger` (VSTest), most tools | `testcase` `classname` and `time` |
| TRX | `--logger trx` (VSTest), `--report-xunit-trx` or `--report-trx` (MTP) | each top-level `UnitTestResult` `duration`, joined to its `TestMethod` `className` |
| xUnit XML | `--report-xunit-xml` (MTP), `--xml` (xUnit console) | `test` `type` and `time` |

The format is chosen by the root element, so one call can mix them. A TRX class name qualified with its assembly
(`Shop.Tests.OrdersTests, Shop.Tests`) is cut at the comma. Durations of data rows nested under a result are not
counted twice.

## Steps

1. Pass the reports of **one** run of every shard. Reports of the same tests on two target frameworks would count them
   twice; pick one framework.
2. `--previous timings.txt` keeps the earlier seconds of classes missing from the reports (a shard that failed early,
   a class that was skipped).
3. Write to a file with `-o`, or to standard output. `--json` writes a JSON object instead of lines.

## Example

```sh
test-shards learn reports/shard-*.xml --previous ci/test-timings.txt -o ci/test-timings.txt
```

```text
51.4 Shop.Tests.Checkout.PaymentTests
45.1 Shop.Tests.Orders.HistoryTests
0.25 Shop.Tests.Money.RoundingTests
```

## How fresh is fresh enough

Timings only steer the balance; correctness never depends on them. Refresh when the shards drift apart by more than
you'd like, for example weekly or after a large change. New classes are estimated from their number of tests until
then.

## Failure modes

- **A report is missing:** exit code 1, `Report '...' does not exist.`
- **Unknown format:** exit code 1, naming the root element and the formats that are understood.
- **Not XML, or XML with a DTD:** exit code 1, `not valid XML`. DTDs are refused.

---

<!-- nav -->
- Previous: [Plan a shard](plan-a-shard.md)
- [Documentation home](../README.md)
- Next: [Run on GitHub Actions](github-actions.md)
