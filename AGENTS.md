# Hardware website

This project helps a village hardware shop sell construction materials and arrange lorry deliveries. It also gives Minura a working product he can demonstrate and explain in a software engineering internship interview.

## Product decisions

- Start with one workflow that the owner can validate. The proposed first milestone is a customer requesting a delivered price and the shop replying with a quote. Confirm how the owner records quantities, delivery charges and accepted quotes before implementing the pricing rules.
- Keep the customer journey usable on an ordinary phone. Use visible labels, keyboard-accessible controls, clear error messages and layouts that work on narrow screens. Confirm the customer-facing language with the owner.
- Use fictional customers, locations and prices in public demos. Record business outcomes only when measured with the owner's agreement.

## Engineering practices

- Prefer a single deployable backend with clear feature boundaries while one team owns the product. Record consequential decisions and the trade-offs behind them.
- Keep business rules independently testable. On the server, validate quantities and units, calculate money with decimal types, and check staff permissions before revealing or changing customer requests. Keep credentials outside source control and personal details out of logs.
- Version database changes. Preserve the quoted quantities, unit prices and delivery fee when catalogue prices change. Handle repeat submissions deliberately.
- Deliver small changes on descriptive branches with conventional commits. Explain the user-facing change and how it was tested in each pull request. Preserve unrelated work and get approval before pushing to protected branches.
- Automate formatting or lint checks, type checking where applicable, tests and the production build in CI. Test the pricing rules, persistence and staff access at the appropriate layer. Exercise the main journey end to end, including at least one failure a real user might encounter.
- Keep setup and verification commands reproducible from a clean checkout. Document demo data and configuration separately from the shop's real operating data. Before a live pilot, verify database backup and restore, error reporting and the release rollback path.
- For each milestone, keep evidence Minura can explain in an interview: the shop problem, his implementation decision, how he verified it, and what changed after feedback.
