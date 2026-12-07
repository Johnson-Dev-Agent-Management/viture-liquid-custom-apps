# Working in this repository

Build browser applications for the Windows Liquid WebXR runtime. Read README.md and docs/repository-setup.md. Keep immersive scenes stationary unless the task calls for movement. Keep mouse and keyboard access usable when XR is unavailable. Follow the validation commands in the README and identify the exact tested revision.

Use codexcodemachine for implementation branches and PRs. Joshbomb75 handles account setup, human review, merges and release decisions. Use the fork route if the implementation account has no upstream write access. Keep credentials out of source, builds and PR jobs. Use PR workflows with read-only tokens and actions pinned by full commit SHA.

Report browser simulation separately from tests on Liquid glasses. Record a hardware pass only after a person has tested that build on the actual adapter and glasses. Preserve explicit owner review for changes to code, workflow, tests, dependencies, CODEOWNERS and settings. Automated checks cannot supply human approval.
