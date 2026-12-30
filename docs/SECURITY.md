# Security

| Risk | Protection |
| --- | --- |
| Password theft | scrypt hashes. Session, reset and verification tokens are stored only as hashes |
| Guessing | Limits per address and per account, kept in the database |
| Account takeover through somebody else's email | Verification asks for the account password; a reset link ends all sessions |
| Access by role | Checked inside every action, page and file route. Hiding a menu item is only cosmetic |
| Privilege growth | Nobody can grant more than they hold. Only a Super Admin edits roles. One active Super Admin always remains |
| Student data | Queries are tied to the signed-in user. Unknown and forbidden files both answer 404 |
| Script injection | Rich text is cleaned on saving and on display. Sections are typed data. Strict security headers |
| Form forgery | Same-site cookies and the framework's origin check on server actions |
| Dangerous uploads | Allowed types only, checked by content and size. No SVG or HTML. Request attachments are private |
| Fake payments | Signed server confirmation or a named admin. Prices never come from the browser |
| Spreadsheet formulas in exports | Neutralised |
| Spam | Hidden field and hourly limits |

Actions by staff are recorded in the audit log. IP addresses are stored only as keyed hashes. Analytics start only after consent.

## Known limits

- The content policy allows inline scripts, which the framework needs without per-request nonces. The cleaning above is therefore the main defence against injected scripts.
- No two-factor login yet. Use a long unique password for every staff account.
- Uploaded files are not scanned for viruses. Be careful with attachments from strangers.
- No independent penetration test has been done.
- The legal pages are drafts and need a lawyer.