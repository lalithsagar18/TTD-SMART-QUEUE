# Security Policy

## Supported Versions

Only the latest main branch of TTD Live Smart Queue Management System is supported.

| Version | Supported          |
| ------- | ------------------ |
| dev     | :white_check_mark: |

## Security Features Implemented

1. **Password Hashing**: We use `passlib` with the `bcrypt` algorithm to hash passwords before database storage.
2. **Role-Based Access Control (RBAC)**: Enforced server-side for DEVOTEE, STAFF, and ADMINISTRATOR endpoints.
3. **Session Tokens**: JWT access tokens are valid for 30 minutes, and refresh tokens are valid for 7 days.
4. **Environment Secrets**: Secrets are kept outside of version control in `.env` files.
5. **No Token Logging**: Logger configurations exclude parameters containing passwords, tokens, or JWTs.
6. **QR Code Replay Prevention**: QR codes generated use high-entropy unique tokens and are expired immediately upon entry scan.
7. **Duplicate Prevention**: Bookings and tokens check uniqueness logic in SQL transactions.

## Reporting a Vulnerability

Please do not report security issues publicly. Contact the development team or file a private security advisory for this project.
