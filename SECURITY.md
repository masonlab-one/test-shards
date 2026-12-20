# Security policy

## Supported versions

Only the latest released version on nuget.org gets security fixes. Before 1.0.0, that is the latest 0.x release.

## Reporting a vulnerability

Please **don't** open a public issue. Report it privately through GitHub's
[private vulnerability reporting](https://github.com/masonlab-one/test-shards/security/advisories/new).

Include what you found, how to reproduce it, and which version it affects. We aim to reply within 5 working days and to
agree a disclosure date with you.

## Scope

In scope: the `MasonLab.TestShards` tool and the GitHub Action (`action.yml`) in this repository.

## What the tool reads

The tool reads the test assemblies, timings files and test reports you pass it. It never loads or runs a test
assembly: it reads its metadata. Reports are parsed as XML with DTDs refused. The action passes its inputs to the tool
through environment variables, never by expanding them into the script.
