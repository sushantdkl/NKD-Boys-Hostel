# Application interfaces

The existing UI uses POST Server Actions in src/server/actions. The session cookie resolves to an active user, role and permission set. Inputs go through server validation, then domain services and PostgreSQL. Successful actions return ok and data. Failures return ok false with an error code, safe message and optional fields. The SRS list of resource routes is proposed. There is no general-purpose CRUD service. Never trust an actor, amount total or tenant derived from a form.
