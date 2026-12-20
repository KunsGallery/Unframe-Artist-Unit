# My works, tabbed portfolio editor, fixed role

Approved by the owner on 2026-12-20.

**Why.** Artists could not find where to add works, the editor listed everything on one page, the size fields existed only in the profile wizard, and anyone could switch roles by saving the form.

**Approaches.** A separate works page (chosen) keeps one job per page. Anchors on the long page were already there and did not help. Collapsible sections would still hide works among page settings.

- `/dashboard/works`: list, add, edit and delete. Each save writes only `siteWorks`. The form (`components/work-fields.tsx`) is shared with the profile wizard. Old free-text sizes are read into height and width for the artist to check.
- `/dashboard/profile`: tabs for basics, CV, page design, process notes, and publish and inquiries. It no longer writes its own copy of works.
- Role: chosen once. The owner writes `requestedAccountType`; a reviewer approves it in `/admin` or `/admin/access`, which updates the private and public copies together. `firestore.rules` blocks direct changes.
- Release order: rules first, then the site.
- Left out: reordering works, and moving an artist's existing public page when the role changes.
