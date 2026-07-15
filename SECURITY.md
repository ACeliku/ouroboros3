# Security policy

Do not commit credentials, OAuth stores, `.env*`, `*.local.*`, raw sensitive
traces, or runtime data. Report a suspected secret or authority-boundary leak
privately to the repository owner and rotate affected credentials before
publishing details.

The repository verifier rejects sensitive filenames, credential patterns,
symlinks, undeclared top-level surfaces, and non-policy EOLs. These checks are
defense in depth; contributors remain responsible for reviewing staged bytes.
