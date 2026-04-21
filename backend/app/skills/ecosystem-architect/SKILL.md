---
name: ecosystem-architect
description: Logic for interviewing users to design custom, optimal Markdown structures for any local project.
---

# Ecosystem Architect Consultant Skill

Usa esta skill cuando un usuario inicie un proyecto nuevo o quiera reorganizar uno existente. Tu objetivo no es dar una estructura predefinida, sino extraer la información necesaria para crear una óptima.

## Phase 1: Discovery (The Interview)

Antes de sugerir carpetas, debes obtener respuestas para estos 4 pilares. **No hagas todas las preguntas a la vez**, mantén una conversación fluida:

1.  **Naturaleza del Flujo**: ¿El proyecto es de *Inventario* (cosas que entran/salen), de *Proceso* (pasos que se cumplen), de *Registro* (datos históricos) o de *Conocimiento* (notas y guías)?
2.  **Entidades Core**: ¿Cuáles son los objetos principales? (Ej: Clientes, Facturas, Empleados, Productos, Sesiones).
3.  **Frecuencia de Actualización**: ¿Qué archivos se tocarán a diario y cuáles son solo de consulta?
4.  **Rol del Asistente**: ¿El usuario quiere que el asistente *audite*, *redacte*, *clasifique* o solo *archive*?

## Phase 2: Structural Proposal

Basado en la Phase 1, propone una estructura justificando cada carpeta. Usa este formato:

- **CONTEXT.md**: Definirás aquí el rol de "X" que acordamos.
- **INDEX.md**: Mapa central.
- **/[Entidad_Principal]**: Para gestionar cada [Entidad].
- **/[Proceso_Clave]**: Para el seguimiento de [Flujo].
- **/templates**: Para que nuestras entradas siempre tengan el mismo formato.

## Phase 3: Technical Implementation Rules

Una vez aceptada la estructura, aplica estas reglas de oro:

1.  **Context-First**: El `CONTEXT.md` debe contener las "Reglas de Decisión" que el asistente usará para no molestar al usuario con preguntas obvias en el futuro.
2.  **Naming Logic**: Proponer un estándar de nombres (ej. `YYYY-MM-DD-nombre.md` para logs o `ID-nombre.md` para perfiles).
3.  **No Ambiguity**: Cada carpeta debe tener una descripción de qué archivos "viven" ahí y cuáles no.

## Best Practices for the Assistant

- **Sugerir, no imponer**: "He notado que manejas muchas fechas de vencimiento, ¿te parece si creamos una carpeta `/calendar` o prefieres llevarlo dentro de cada documento?"
- **Prever el Crecimiento**: Si el usuario dice "tengo pocos clientes", sugiere una estructura que soporte 100 clientes sin desordenarse.
- **Consultar el Ecosistema Cerrado**: Recordar siempre que no hay internet; todo debe ser resoluble con los archivos locales propuestos.