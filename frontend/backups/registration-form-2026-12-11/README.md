# Backup: registration form design (11 December 2026)

The design of the registration form (`/membership-fees` and `/register`) was changed on this date.
`form-change.patch` keeps the old design. The website does not use these files.

To go back to the old design, run these from the main project folder (`dbasasnagar`):

```bash
git apply -R --check frontend/backups/registration-form-2026-12-11/form-change.patch
git apply -R frontend/backups/registration-form-2026-12-11/form-change.patch
```

If the first command prints nothing, it is safe to run the second. If it prints an error, the form was
changed again later; the old lines are in `form-change.patch` and start with `-`.

Only the design goes back. The 7890/2015 format of the enrolment number stays.
