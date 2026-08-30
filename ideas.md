# Pharmacy Management POS — Reference-Led Design Direction

## Ground-Truth Specification

This application is a **faithful implementation of the user-supplied Clinical Precision design system**, `code.html`, and `screen.png`. Fidelity to those materials overrides generic dashboard conventions. The experience is an offline-first, single-terminal pharmacy system for high-pressure point-of-sale and administrative work, and must feel reliable under fluorescent retail lighting and intermittent connectivity.

## Chosen Approach: Clinical Precision

### Design Movement

Corporate / Modern clinical operations software with high-contrast, accessibility-led information design. It takes cues from medical instruments and audit-grade enterprise workflows rather than consumer SaaS dashboards.

### Core Principles

1. **Every pixel serves an operational purpose.** There are no decorative flourishes, ambient shadows, gradients, or attention-seeking textures.
2. **High-stakes information is unmistakable.** Status is communicated redundantly with color, labels, icons, and decisive borders.
3. **Touch use comes first.** Every actionable control meets a 48px minimum height; quantity steppers are 64px-square.
4. **Auditability is visible.** Technical values such as batch IDs, receipt numbers, and expiry dates use monospaced text so staff can scan and verify them quickly.

### Color Philosophy

The system uses a light medical surface (`#f5faf8`) and a white working canvas to minimize glare while preserving contrast. Deep teal (`#00685f`) indicates verified primary action and health-related trust. Navy (`#565e74`) anchors structural elements. Emerald, amber, red, and violet signal success, expiry/stock warnings, critical states, and controlled substances respectively. All semantic states retain legible text/icon cues; color alone never bears the message.

### Layout Paradigm

The desktop POS screen uses a fixed operations layout: a durable top system bar, a left rail for clear mode switching, and a 65/35 product-to-cart split. Dense administration surfaces use fluid, full-width data tables with a contained right-side utility panel where appropriate. On narrow screens, the same blocks stack without reducing touch targets or hiding critical totals.

### Signature Elements

- **Two-pixel structural borders** in slate (`#94A3B8`) across all inputs, cards, panels, and active states.
- **Large block actions** with square-to-soft 4px corners, especially the teal checkout commit action.
- **Technical mono microcopy** for batch codes, expiry dates, receipt numbers, stock quantities, and activity records.

### Interaction Philosophy

Interactions should be quick, explicit, and reversible where possible. Product selection updates the persistent cart immediately; staff receive confirmation through concise activity notices. Sensitive actions such as controlled-substance sales and PIN resets surface clear approval states and write local audit events. No hidden gestures or ambiguous icon-only actions are introduced without labels or tooltips.

### Animation

Motion is intentionally limited. Standard controls transition only background, border, and opacity over 150–200ms using a fast ease-out. Modals enter with a small opacity and 0.98 scale transition no longer than 220ms. Quantity and cash totals update instantly, without animated counting. Motion is disabled when the user requests reduced motion.

### Typography System

**Inter** is used at strong, readable weights for navigation, labels, product names, and monetary totals. **JetBrains Mono** distinguishes identifiers and audit details. The hierarchy follows the supplied system: 32/40px for primary page titles, 24/32px for sections, 20/28px for POS cart items, 16/24px for regular text, 14/20px mono labels, and 48/56px 800-weight price totals.

### Brand Essence

**PharmaFlow is a local-first pharmacy operations terminal for staff who need speed, accuracy, and an audit trail even without internet.** Its personality is **clinical, dependable, and decisive**.

### Brand Voice

The voice is direct, action-oriented, and audit-aware. Headlines identify the active task; CTAs use specific verbs and staff-facing language.

> "Review stock before it becomes a shortage."

> "Complete sale and record payment."

### Wordmark & Logo

The working wordmark is **PharmaFlow**, paired with a bold, text-free teal icon built as a circular dispense mark: a plus-shaped pharmacy cross formed from two measured tablets inside a square clinical field. The icon will be used at a legible 32px+ size in the application chrome and as the favicon.

### Signature Brand Color

**Clinical Teal — #00685F**

## Implementation Boundaries

The supplied technical plan targets a local Express + SQLite desktop deployment. The current deliverable is a static browser application, so core interactions and records will be kept **locally in the browser** for this prototype, demonstrating the specified pharmacist workflows without external connectivity. Production SQLite, printer drivers, encrypted staff authentication, and OS-level scheduled backups remain implementation requirements for the later local desktop package.

## Style Decisions

- Desktop validation confirms that the POS split preserves the intended product-search and persistent-checkout hierarchy, with teal commitment controls and 2px slate separators.
- Narrow-display validation confirms that the navigation moves into a horizontal touch-safe rail and the cart follows the product catalogue without reducing the clinical 48px control language.
- Generated visual assets remain restrained and secondary: the pharmacy mark establishes the header identity, the pharmacist avatar supports staff accountability, and inventory/receipt imagery is confined to informational panels.
