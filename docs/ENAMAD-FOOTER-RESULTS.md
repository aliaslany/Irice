# azdast.ir footer: implementation and deployment record

Recorded on 2026-10-15 for [PR #3](https://github.com/aliaslany/Irice/pull/3).
The deployment and browser observations below were made on **2026-10-13**;
they are historical results, not a fresh claim about production on 2026-10-15.

## Scope and implementation

The requested targets were the azdast.ir storefront and the Irice repository.
The owner clarified that there was no second website. `www.azdast.ir` redirected
to the same storefront; no separate website or trading application was changed.

The implementation was committed as
`1a2f5d421034ff2c04960ca55bbf34a71fc1bf15` on
`feat/footer-enamad-contact`, originally based on
`70661d8bc5667ddd81e74e0257b80308ac24f3bc`.

- `src/app/layout.tsx`: added the clickable support address
  `mailto:info@azdast.ir` in the shared footer, with left-to-right rendering for
  the address inside the Persian layout and a bounded text-column width.
- `src/components/EnamadBadge.tsx`: retained the official external image and
  verification link, added `referrerPolicy="origin"` on both elements, preserved
  `target="_blank"` with `rel="noopener"`, included the provider's `code`
  attribute, and used a 100 by 100 pixel image on a padded white background.
  `noreferrer` was removed so it would not suppress the requested origin.
- `.env.example` and `deploy/setup.sh`: included the owner-supplied public
  registration identifiers. They are embed identifiers, not API secrets.
- `README.md`: documented the footer and configuration for existing deployments.

The owner-supplied registration was:

```text
ENAMAD_ID=8160967
ENAMAD_CODE=SNM6zan5fKguYLqzzm0h49WZS18sqgJ7
```

Verification link:
<https://trustseal.enamad.ir/?id=8160967&Code=SNM6zan5fKguYLqzzm0h49WZS18sqgJ7>

Image source:
<https://trustseal.enamad.ir/logo.aspx?id=8160967&Code=SNM6zan5fKguYLqzzm0h49WZS18sqgJ7>

## Deployment completed on 2026-10-13

Access used the owner's requested SSH alias, `ssh myvps`.
Production source was `/opt/irice/app`. `irice.service` ran Next.js on port 3000,
and Caddy proxied azdast.ir to `127.0.0.1:3000`.

The new production build was prepared separately in `/opt/irice/footer-build`.
An initial dependency symlink failed because Turbopack rejected a node_modules
symlink outside its build root. Using hard-linked dependencies inside the build
directory resolved that build-environment problem. Production remained on its
existing build during compilation.

The server could not authenticate its HTTPS GitHub fetch. A local Git bundle
transferred over SSH was imported instead, and production source was switched
to the feature branch at `1a2f5d4`.

The public seal identifiers were set in `/etc/irice/irice.env` without printing
its other values. The old environment was preserved as
`/etc/irice/irice.env.before-footer-20261013`. After the isolated build succeeded,
the service was stopped, the build directories were exchanged, and the service
was started. The previous build was preserved outside the repository at
`/opt/irice/next-before-footer-20261013`.

The published Next.js build ID was `RSGLVaXw_dCvKgyYJsTcw`.
`systemctl is-active irice` returned `active`. The source checkout was clean
after the old build was moved outside the repository.

These backup paths describe what was preserved then. Their continued existence
has not been rechecked, and a rollback was not performed or tested. Any future
rollback must inspect the current release and environment first; these backups
may predate subsequent unrelated changes.

## Verification and limits

| Check on 2026-10-13 | Recorded result |
| --- | --- |
| Isolated `pnpm build` | Passed, including TypeScript and generation of 18 static pages |
| `git diff --check` | Passed |
| `bash -n deploy/setup.sh` | Passed |
| HTTPS homepage HTML | Contained the support mailto and exact seal link/image attributes |
| Browser on `/rice/demo-domsiah` | Footer support email and verification link visible |
| External seal image in browser | Failed to load: `complete=true`, `naturalWidth=0`, `naturalHeight=0` |
| VPS HEAD request to official image with azdast.ir referrer | `HTTP/1.1 403 Forbidden` |

The observed HTML contained:

```html
<a href="mailto:info@azdast.ir" dir="ltr">info@azdast.ir</a>
<a href="https://trustseal.enamad.ir/?id=8160967&amp;Code=SNM6zan5fKguYLqzzm0h49WZS18sqgJ7"
   target="_blank" rel="noopener" referrerpolicy="origin"
   aria-label="نماد اعتماد الکترونیکی">
  <img src="https://trustseal.enamad.ir/logo.aspx?id=8160967&amp;Code=SNM6zan5fKguYLqzzm0h49WZS18sqgJ7"
       alt="نماد اعتماد الکترونیکی" referrerpolicy="origin"
       code="SNM6zan5fKguYLqzzm0h49WZS18sqgJ7" width="100" height="100">
</a>
```

This is a reduced excerpt of the observed markup; styling attributes are omitted.
The provider response prevented successful image-display verification. Its cause
was not established. No substitute badge, proxy, or access-control bypass was
introduced, and the registration itself was not independently verified.

The support address was checked as a visible mailto link only; mailbox delivery
was not tested. No full unit/integration/checkout suite, every-breakpoint visual
test, or later production build is claimed by this report.

The captured browser screenshot shows the email and the failed external image
with its Persian alternative text:

![Production footer observed on 2026-10-13](evidence/enamad-footer-2026-10-13.png)

## Repository status inspected on 2026-10-15

GitHub reported PR #3 **closed and not merged**, with head
`2669c727661e9742e704425b54aa14d5e9b49944`, before this documentation commit.
The results are appended to that same branch without reopening or merging the PR.
The initial implementation's successful build does not validate later changes.

The later head has merge-related defects visible in the source: duplicated JSX
attributes in `EnamadBadge.tsx`, unmatched/duplicated footer elements in
`layout.tsx`, and conflicting footer configuration descriptions in `README.md`.
They were not introduced or repaired by this results-only update. Do not deploy
that later head on the strength of the earlier build result.

PR review also recorded two deployment concerns: applying the azdast.ir seal
to unrelated deployment domains, and overwriting replacement seal identifiers
when setup is rerun. Those comments are not marked resolved by this report.

The most informative follow-up is to inspect the current production release,
reconcile the later branch against main, address applicable deployment review
findings, and rerun build/type checks before any new deployment. Recheck the
official image from the registered origin to determine whether its 403 persists.
