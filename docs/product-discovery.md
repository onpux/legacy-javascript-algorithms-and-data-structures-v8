# Product Discovery Brief

> **Archivo:** `docs/product-discovery.md`
> **Fecha:** 2026-07-28
> **Propósito:** Definir qué se construye, por qué existe y qué no se hará.

---

## 1. Problema

Los desarrolladores que han completado el certificado **Legacy JavaScript Algorithms and Data Structures (V8)** de freeCodeCamp necesitan una forma de demostrar —con código real, no solo con un badge— que dominan JavaScript como lenguaje, incluyendo:

- Diseño de APIs coherentes
- Programación funcional y ES6+
- Algoritmos y estructuras de datos aplicados con criterio
- Testing como parte del proceso de desarrollo
- Documentación que evidencia pensamiento de ingeniería

Un badge de freeCodeCamp acredita que se completaron los ejercicios. Un proyecto bien diseñado demuestra que se pueden aplicar esos conceptos para resolver un problema real.

---

## 2. Solución

Un **Query Engine para colecciones JSON** con las siguientes características:

- API fluida y encadenable (`query(data).where(...).orderBy(...).select(...).execute()`)
- Ejecución diferida (lazy): las operaciones se almacenan y solo se ejecutan al llamar `execute()`
- Inmutabilidad: cada método devuelve una nueva instancia con la operación añadida
- Sin dependencias externas: JavaScript estándar, ES Modules
- Probado unitariamente con casos normales, límite y errores
- Acompañado de un playground web (HTML+CSS+JS nativo) para probar sin instalar nada

---

## 3. Audiencia

| Perfil | ¿Qué busca? | ¿Qué ve? |
|--------|-------------|----------|
| Reclutador técnico | Saber si el candidato escribe código con criterio | API limpia, tests, documentación |
| Desarrollador senior | Evaluar diseño, no cantidad de features | Arquitectura, decisiones documentadas |
| El propio autor | Tener una pieza de portafolio que demuestre lo que sabe | Un proyecto terminado, no una lista interminable de funcionalidades |

---

## 4. Principios del producto

1. **Calidad sobre cantidad.** Es preferible un módulo pequeño y sólido que una docena de módulos a medio hacer.
2. **Sin scope creep.** Cada archivo existe porque aporta valor al objetivo central. No se implementan features para "cubrir temario".
3. **El API es el producto.** La experiencia de quien usa la librería es la prioridad. La API debe sentirse natural, consistente e intuitiva.
4. **Los tests no son un añadido.** Son parte del proyecto desde el diseño, no una verificación posterior.
5. **La documentación responde preguntas, no ocupa espacio.** README + un documento de decisiones de diseño. Nada más.

---

## 5. Lo que NO es este proyecto

- ❌ No es una aplicación comercial
- ❌ No es un CRUD
- ❌ No es un clon de MongoDB, Lodash o Underscore
- ❌ No es un benchmark de rendimiento
- ❌ No es una implementación exhaustiva de todas las estructuras de datos conocidas

---

## 6. Stack

| Capa | Tecnología | Razón |
|------|-----------|-------|
| Lenguaje | JavaScript (ES6+) | Requisito del certificado |
| Módulos | ES Modules (`import`/`export`) | Estándar, sin bundler |
| Tests | Node.js `assert` o similar | Sin dependencias externas |
| Playground | HTML5 + CSS3 + JS nativo | Sin frameworks, alineado con el proyecto hermano de HTML/CSS |
| Documentación | Markdown | README + docs/design-decisions.md |

---

## 7. Criterios de éxito

El proyecto está completo cuando:

- [ ] La API del Query Engine es coherente y estable
- [ ] Las operaciones `where`, `orderBy`, `select`, `limit` funcionan correctamente
- [ ] La ejecución diferida funciona (sin llamar a `execute()` no se procesa nada)
- [ ] La inmutabilidad se mantiene (cada método devuelve una nueva instancia)
- [ ] Los tests cubren casos normales, límite y errores
- [ ] El playground web permite probar el motor desde el navegador
- [ ] La documentación permite entender el diseño sin leer todo el código
- [ ] El repositorio transmite calidad antes que cantidad

---

## 8. Restricciones

| Área | Restricción |
|------|-------------|
| Dependencias | Cero. Sin Lodash, Sin axios, Sin frameworks. Solo JavaScript estándar |
| Almacenamiento | El proyecto debe poder correr desde un archivo local o GitHub Pages |
| Tests | Deben correr sin instalación adicional (Node.js nativo) |
| Playground | Un solo HTML + CSS + JS, sin build step |

---

## 9. Riesgos

| Riesgo | Mitigación |
|--------|------------|
| Scope creep ("y si añado esto también...") | El discovery brief es el contrato. Fuera del alcance no se implementa |
| API inconsistente por iteraciones de diseño | Fase A1 (diseño de API) se congela antes de escribir código |
| Playground demasiado complejo | Se limita a 4 secciones: Dataset, Query, Pipeline, Result |
| Tests insuficientes por querer "terminar rápido" | Los tests se definen antes de la implementación (A2 antes de A3) |
