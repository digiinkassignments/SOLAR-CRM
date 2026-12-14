# Company email setup

Each company manages its own business sender in **Settings > SMTP & Email**. Only its Super Admin can manage this connection.

1. Enter sender name, provider-authorised sender email and optional reply-to email.
2. Enter the provider SMTP hostname, port, username and SMTP/app password. Use TLS/STARTTLS or SSL; plaintext connections are not supported.
3. Enable company business emails and save. Passwords are encrypted and never returned to the browser; a blank password preserves the saved value.
4. Select **Check connection**, then **Send test email** to your own inbox. Check the sender, reply-to, inbox and spam folder. Successful authentication does not validate every sender alias; provider acceptance does not guarantee inbox placement.
5. Review recent email attempts in the same screen. Fix the connection and resend manual quotation/invoice emails as appropriate. **Retry failed automated emails** resumes eligible jobs with definite SMTP failures. It does not replay sent or uncertain jobs. Check the mailbox before manually retrying an uncertain delivery.

Quotations, invoices, customer welcome, greetings, staff welcome/credentials, calendar invitations and follow-up/admin reminder emails use the company mailbox. Missing/paused/failed company SMTP never falls back to Digiink's platform credentials. Configuring SMTP can resume pending automated jobs subject to their existing recipient, event freshness and deduplication checks.

Platform OTP/password recovery, sign-in security, subscription/renewal and SaaS onboarding emails retain the platform sender. Company business email configuration does not change these platform credentials.

Existing complete SMTP settings using TLS/SSL migrate into company-bound encrypted storage. Legacy plaintext passwords are removed after migration/save. Every company uses its own database/settings. SMTP connections require a public provider hostname, pin the resolved public address and verify the provider TLS certificate.

The SMTP provider must allow the selected authentication method and sender address. Provider account setup remains with the client. This feature does not create a mailbox or configure its domain DNS.
