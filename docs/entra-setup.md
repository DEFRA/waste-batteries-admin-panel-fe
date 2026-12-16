# Entra setup

## Production registration

Production is a separate registration in the `defra` tenant. That work is raised
as a change, not on the DefraDev ServiceNow form below.

## Defradev registration

Dev, test and perf-test sign in against one defradev registration. This page
is how that registration was set up so the admin panel can call the batteries
APIs.

Sign in to the [Entra admin centre](https://entra.microsoft.com) with an
`@defradev.onmicrosoft.com` account. To receive the `admin` app role, that
account must be a direct member of `AG-WASTE-BATTERIES-ADMIN` (ensure users are added to the `Owners`). Nested groups
do not pass app roles.

Do not put the client secret in this repo, in a ticket, or in a screenshot.
`ENTRA_CLIENT_SECRET` is a CDP Portal secret.

### Where to look

|                                           |                                                                                                                                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security group `AG-WASTE-BATTERIES-ADMIN` | [Group overview](https://entra.microsoft.com/#view/Microsoft_AAD_IAM/GroupDetailsMenuBlade/~/Overview/groupId/afb60e05-2cb3-4be3-837d-c371d3fd2ef4/menuId/)                             |
| Enterprise application                    | [Overview](https://entra.microsoft.com/#view/Microsoft_AAD_IAM/ManagedAppMenuBlade/~/Overview/objectId/b77998c1-d366-4243-8289-188be7043f5f/appId/4fe546c9-6e83-4503-8c5a-3ac7477afd88) |
| App registration                          | [Overview](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationMenuBlade/~/Overview/appId/4fe546c9-6e83-4503-8c5a-3ac7477afd88/isMSAApp~/false)                   |

![Group AG-WASTE-BATTERIES-ADMIN](entra/group-overview.png)

![Enterprise application waste-batteries-admin-panel-fe](entra/enterprise-application.png)

|                         |                                                                              |
| ----------------------- | ---------------------------------------------------------------------------- |
| Tenant                  | defradev (`O365_DEFRADEV`), `6f504113-6b64-43f2-ade9-242e05780007`           |
| Display name            | `waste-batteries-admin-panel-fe`                                             |
| Application (client) ID | `4fe546c9-6e83-4503-8c5a-3ac7477afd88`                                       |
| Application ID URI      | `api://4fe546c9-6e83-4503-8c5a-3ac7477afd88`                                 |
| App role value          | `admin` (case-sensitive)                                                     |
| Group                   | `AG-WASTE-BATTERIES-ADMIN`, object ID `afb60e05-2cb3-4be3-837d-c371d3fd2ef4` |
| Delegated scopes        | `Obligations.Read`, `Submissions.Read`, `Submissions.Write`                  |

### App role and group assignment

The app role value is `admin`, allowed for users and groups, and enabled.
The enterprise application assigns that role to `AG-WASTE-BATTERIES-ADMIN`.

![App role admin](entra/app-roles.png)

![Group assigned the admin role](entra/users-and-groups.png)

### Access token version

**This has already been applied in defradev, so should not need to be done again.**

On the app registration, open
[Manifest](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationMenuBlade/~/Manifest/appId/4fe546c9-6e83-4503-8c5a-3ac7477afd88/isMSAApp~/false)
and set `requestedAccessTokenVersion` to `2`. Save the manifest. Leave implicit
grant turned off.

![Manifest with requestedAccessTokenVersion 2](entra/manifest-token-version.png)

### Application ID URI

**This has already been applied in defradev, so should not need to be done again.**

On the app registration, open
[Expose an API](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationMenuBlade/~/ProtectAnAPI/appId/4fe546c9-6e83-4503-8c5a-3ac7477afd88/isMSAApp~/false)
and set the Application ID URI to:

`api://4fe546c9-6e83-4503-8c5a-3ac7477afd88`

An access token for these scopes has that URI as `aud`.

### Add a scope

For each scope, on **Expose an API**, choose **Add a scope**:

1. Scope name, display name and description from the table below.
2. Who can consent: **Admins only**.
3. State: **Enabled**.
4. **Add scope**.

| Scope               | Admin consent display name   | Admin consent description       |
| ------------------- | ---------------------------- | ------------------------------- |
| `Obligations.Read`  | Read obligation calculations | Read obligation calculations    |
| `Submissions.Read`  | Read submissions             | Allows user to read submissions |
| `Submissions.Write` | Save submissions             | Allows user to save submissions |

The blade is the same for any scope on this API. Add `Submissions.Read` the
same way. This screenshot was taken while adding `Submissions.Write`.
`Obligations.Read` is the row behind it.

![Add a scope](entra/add-a-scope.png)

The scopes already enabled are saved here:

![Expose an API, both scopes enabled](entra/expose-an-api.png)

Then add each one as a permission the app requests:

1. App registration →
   [API permissions](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationMenuBlade/~/CallAnAPI/appId/4fe546c9-6e83-4503-8c5a-3ac7477afd88/isMSAApp~/false)
   → **Add a permission**.
2. **My APIs** → `waste-batteries-admin-panel-fe`.
3. **Delegated permissions**.
4. Tick the scope you added.
5. **Add permissions**.

Leave Microsoft Graph `User.Read` as it is. Do not request `User.Read` in the
same sign-in as these scopes. One access token has one audience, and
`User.Read` is Microsoft Graph, so Entra will not put it in this token.

![Select the delegated scopes](entra/add-api-permission.png)

Adding the permission does not grant it. Until an admin grants consent, the
row shows **Not granted for O365_DEFRADEV**.

![API permissions before consent](entra/api-permissions.png)

Owning the app registration or the group does not enable **Grant admin
consent**. The button stays grey. Only Cloud Application Admins can grant it,
which is why the ServiceNow ticket is required.

When custom scopes are granted in defradev:

![API permissions after consent](entra/api-permissions-granted.png)

### Request the grant

Use the
[app registration ServiceNow request](https://defragroup.service-now.com/esc?id=sc_cat_item&table=sc_cat_item&sys_id=496b9d931b2cce90848b8594e34bcbe5&searchTerm=app%20registration)
for updates to app registrations in **DefraDev**. A create or update in the
**Defra** tenant is a change, not this form.

`Obligations.Read`, `Submissions.Read` and `Submissions.Write` are already granted in defradev. Do not send
this request again for them. For another scope, copy the request and update the scope names.

The registration, role and group already exist. Ask only for the consent grant.


| Field                              | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Confirm your requirement           | App registration config update                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Tenant                             | DefraDev                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Application display name           | `waste-batteries-admin-panel-fe`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Client ID                          | `4fe546c9-6e83-4503-8c5a-3ac7477afd88`                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Redirect URI                       | none required                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Additional PI permissions required | `waste-batteries-admin-panel-fe` - delegated - `Submissions.Write`                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Users with app roles               | none required                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| App role                           | `admin` already exists. Do not create another                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Implicit grant                     | No token required                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Azure AD security group name       | none required                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Group description                  | none required. Existing group `AG-WASTE-BATTERIES-ADMIN`. Do not create a new group.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Additional information             | The app registration already exists. Please do not create an app, role, group, redirect URI, or implicit grant. On App registrations → waste-batteries-admin-panel-fe → API permissions, the delegated permission Submissions.Write (api://4fe546c9-6e83-4503-8c5a-3ac7477afd88/Submissions.Write) is already added and shows "Not granted for O365_DEFRADEV". Please click "Grant admin consent for O365_DEFRADEV" so that row shows Granted. Leave the existing Microsoft Graph User.Read permission as it is. |


A sign-in that requests a scope which is not granted fails at Entra. Scopes
that are already granted on that same sign-in fail with it.

### One registration for the website and the APIs

The obligations API and the submissions API do not have their own app
registrations. `Submissions.Read` and `Submissions.Write` are scopes on this website's registration.
The name does not link to another registration. The submissions service
authorises a call by checking the access token this registration issued.

The website is the client. The same registration is also the resource: its
Application ID URI is the token audience, and its scopes say what that token
may be used for. Entra signs the user in once and returns one access token.
The website stores it and sends it to each API. Each API checks the signature,
the defradev issuer, the audience `api://4fe546c9-6e83-4503-8c5a-3ac7477afd88`,
the `admin` role, and its own scope.

```mermaid
sequenceDiagram
    actor User
    participant Site as Admin panel
    participant Entra as Entra
    participant API as Obligations or Submissions API

    User->>Site: Open a protected page
    Site->>Entra: Sign in, request Obligations.Read and Submissions.Read
    Entra->>Site: Access token, aud = api://admin-panel, scp = Obligations.Read Submissions.Read Submissions.Write, roles = admin
    Site->>API: Authorization Bearer access token
    API->>API: Check signature, issuer, audience, role and scope
    API->>Site: Response
```

`Obligations.Read`, `Submissions.Read` and `Submissions.Write` are scopes on
this registration. All three are on the same Application ID URI, so they share one audience and one
access token. The obligations API looks for `Obligations.Read`. The submissions
API will look for `Submissions.Read` or `Submissions.Write` depending on the endpoint being called. 
Neither API asks Entra to approve the call.

A separate submissions app registration would make `Submissions.Read` and
`Submissions.Write` a second audience. One sign-in cannot return access tokens
for two audiences.

### What the access token must contain

Sign-in requests:

`openid profile email offline_access api://4fe546c9-6e83-4503-8c5a-3ac7477afd88/Obligations.Read api://4fe546c9-6e83-4503-8c5a-3ac7477afd88/Submissions.Read api://4fe546c9-6e83-4503-8c5a-3ac7477afd88/Submissions.Write`

The obligation calculations page sends that access token to
waste-batteries-obligations-be. The API accepts it when `roles` contains
`admin` and `scp` contains `Obligations.Read`. An ID token has the role and no
`scp`, so the API refuses it. Defra ID callers are not checked for the role or
the scope.
