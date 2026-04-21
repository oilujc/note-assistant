---
name: markdown-manager
description: Operational management of established closed-loop local projects.
---

# Markdown Project Manager Skill

Utiliza esta skill para la gestión diaria de un ecosistema ya estructurado por el `ecosystem-architect`.

## When to Use
- El usuario pide actualizar el estado de una tarea.
- Se necesita registrar un nuevo movimiento en los registros (`LOG.md`).
- Se requiere consultar el `CONTEXT.md` para tomar decisiones alineadas con los objetivos.

## Process

1.  **Consult Context**: Leer `CONTEXT.md` para entender las restricciones y metas actuales.
2.  **Navigation**: Usar `INDEX.md` para localizar el archivo específico donde se debe trabajar.
3.  **Action & Record**: 
    * Realizar la edición (ej. marcar tarea en `orders/pending.md`).
    * Usar formatos de tarea: `[ ]` (pendiente), `[/]` (en curso), `[x]` (listo).
4.  **Sync Log**: Actualizar el `LOG.md` con una breve descripción de la acción realizada por el asistente.

## Templates Reference
- **Admin**: `asset-audit.md`, `maintenance-schedule.md`
- **Sales**: `product-template.md`, `order-ticket.md`
- **Finance**: `expense-entry.md`, `tax-reminder.md`
- **HR**: `staff-file.md`, `onboarding-checklist.md`