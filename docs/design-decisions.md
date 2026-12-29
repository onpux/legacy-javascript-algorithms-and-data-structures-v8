# Design Decisions

> **Archivo:** `docs/design-decisions.md`
> **Propósito:** Justificar las decisiones arquitectónicas importantes del Query Engine.

---

## 1. ¿Por qué lazy execution?

### Decisión

Las operaciones no se ejecutan hasta que se llama a `.execute()`. Cada método (`where`, `orderBy`, `select`, `limit`) solo almacena la operación en una pipeline interna.

### Alternativa considerada

Ejecución eager: cada método procesa los datos inmediatamente y pasa el resultado al siguiente.

### Por qué lazy

1. **Composición.** El usuario puede construir una consulta base y reutilizarla en múltiples variantes sin ejecutarla:

```javascript
const base = query(users).where(u => u.active);
const adults = base.where(u => u.age >= 18).execute();
const minors = base.where(u => u.age < 18).execute();
```

Con ejecución eager, `base` ya habría filtrado por `active` y no podría reutilizarse.

2. **Rendimiento diferido.** El motor puede optimizar el orden de ejecución (filtros primero, luego ordenación, luego proyección) independientemente del orden en que el usuario encadenó los métodos.

3. **Sin efectos secundarios.** Hasta que se llama a `execute()`, no se itera la colección original. No hay iteraciones parciales ni estados inconsistentes.

### Compromiso

La pipeline almacena todas las operaciones en un array. Para consultas muy largas (cientos de operaciones), la creación de nuevos arrays en cada método tiene costo de memoria. En la práctica, las consultas rara vez superan 5-10 operaciones, por lo que es un compromiso aceptable.

---

## 2. ¿Por qué inmutabilidad?

### Decisión

Cada método devuelve una **nueva** instancia de `Query`. La instancia original no se modifica.

```javascript
const q1 = query(users).where(u => u.age >= 18);
const q2 = q1.orderBy('age');     // q1 sigue teniendo solo where
const q3 = q1.limit(5);           // q1 sigue teniendo solo where
```

### Alternativa considerada

Mutabilidad: cada método modifica `this` y devuelve `this`.

### Por qué inmutable

1. **Seguridad en composición.** El usuario puede crear una consulta base y derivar variantes sin miedo a efectos secundarios. Esto es especialmente valioso en el playground, donde la consultase edita interactivamente.

2. **Razonamiento local.** Dada una instancia de Query, su pipeline no cambia. Esto simplifica la depuración: no hay que preguntarse "¿quién modificó esta instancia?".

3. **Paralelismo futuro.** Si en el futuro el motor soportara ejecución paralela de pipelines independientes, la inmutabilidad elimina riesgos de condiciones de carrera.

### Compromiso

Cada método crea un nuevo array (copia de la pipeline anterior más la nueva operación). Para pipelines muy largas, esto tiene costo O(n) en cada llamada. Se acepta porque (a) las pipelines son cortas, y (b) la claridad del código y la seguridad de composición valen más que la micro-optimización.

---

## 3. ¿Cómo se combinan múltiples `where()`?

### Decisión

Cada `where()` añade un filtro a la lista interna. En ejecución, se aplican **todos** secuencialmente con `Array.filter()`. Un elemento debe pasar **todos** los filtros (AND lógico).

```javascript
query(users)
    .where(u => u.age >= 18)
    .where(u => u.country === 'MX');
// Equivalente a: users.filter(u => u.age >= 18 && u.country === 'MX')
```

### Alternativas consideradas

1. **Sobrescribir.** Solo el último `where()` cuenta. Esto es más simple pero menos expresivo.
2. **OR.** El segundo `where()` amplía en lugar de restringir. Útil pero inconsistente con el comportamiento esperado de una consulta.
3. **Combinador explícito.** Pasar un operador: `.where([f1, f2], 'or')`. Más flexible pero más complejo.

### Por qué AND

Es el comportamiento más intuitivo. Cuando alguien escribe dos `where()` seguidos, espera que ambos se cumplan. Es el mismo comportamiento que SQL (`WHERE age >= 18 AND country = 'MX'`), MongoDB (`find({age: {$gte: 18}, country: 'MX'})`), y la mayoría de los sistemas de consulta.

Si en el futuro se necesita OR, se podrá añadir un combinador, pero YAGNI hasta que haya un caso de uso real.

---

## 4. ¿Por qué el orden de ejecución es fijo?

### Decisión

Independientemente del orden en que el usuario encadene los métodos, la ejecución sigue este orden:

1. **Filtros** (`where`) — primero, para reducir el conjunto de datos
2. **Ordenación** (`orderBy`) — sobre el conjunto filtrado
3. **Proyección** (`select`) — sobre el conjunto ordenado
4. **Límite** (`limit`) — al final, para truncar el resultado

### Alternativa considerada

Ejecutar las operaciones en el orden exacto en que fueron encadenadas.

### Por qué orden fijo

Filtrar primero es **óptimo por rendimiento**: reduce el tamaño de los datos antes de operaciones costosas como ordenación. Ejecutar `select` antes de `orderBy` impediría ordenar por campos que no están en la proyección. El orden fijo evita este problema.

El usuario no necesita pensar en el orden óptimo; el motor lo maneja. Y puede encadenar los métodos en el orden que le resulte más legible.

### Compromiso

Si un usuario necesita un orden de ejecución no estándar (por ejemplo, limitar antes de filtrar), no puede hacerlo con esta API. No se ha identificado un caso de uso real que lo requiera. Si aparece, se puede añadir un método `pipeline(customOrder)`.

---

## 5. ¿Cómo se manejan los errores?

### Decisión

Los parámetros se validan **en el momento de la llamada al método**, no en `execute()`. Todos los errores usan tipos JavaScript estándar (`TypeError`, `RangeError`).

```javascript
query(users).limit(-1); // TypeError aquí, no en execute()
```

### Alternativa considerada

Validar en `execute()`. Esto permitiría construir consultas inválidas y solo fallar al ejecutarlas.

### Por qué validación temprana

1. **Feedback inmediato.** El error ocurre cerca de su origen. Es más fácil de depurar.
2. **Fail fast.** Una consulta inválida no debería existir siquiera. Si no se valida hasta `execute()`, el usuario puede construir una consulta, pasarla por varias funciones, y recién al ejecutarla descubrir que es inválida.
3. **Claridad del mensaje de error.** Sabemos exactamente qué método falló y por qué.

### Compromiso

La validación temprana impide almacenar consultas temporalmente inválidas. No se ha identificado un caso de uso que lo requiera.

---

## 6. ¿Por qué `select()` con array y no con spread?

### Decisión

`select()` recibe un array de strings:

```javascript
query(users).select(['name', 'age']);
```

En lugar de:

```javascript
query(users).select('name', 'age');   // spread
query(users).select('name', 'age');   // múltiples args
```

### Por qué

Un único array es más predecible: el usuario puede construirlo dinámicamente con la misma sintaxis con la que lo pasa. Con spread, el usuario tendría que usar `apply` o spread en su código también:

```javascript
const fields = ['name', 'age'];
query(users).select(fields);    // array: funciona
query(users).select(...fields); // spread: necesario si no usamos array
```

El array es más explícito y consistente con el resto de la API.

---

## 7. ¿Por qué `query()` como función y no como clase exportada?

### Decisión

Se exporta una función `query()` que crea internamente una instancia de `Query`. La clase `Query` no se exporta.

```javascript
import { query } from './src/query-engine.js';
// import { Query } from './src/query-engine.js'; // ❌ No exportado
```

### Por qué

1. **La API es la función.** El usuario no necesita saber que existe una clase `Query`. La interfaz pública es la función y los métodos de la instancia.
2. **Flexibilidad de implementación.** Si en el futuro se cambia la implementación interna (por ejemplo, a una función de fábrica en lugar de una clase), la API pública no cambia.
3. **Menos superficie de API.** Menos cosas que aprender, menos cosas que romper.

---

## 8. ¿Por qué `private` fields (#) y no `_` convención?

### Decisión

Se usan campos privados reales de JavaScript (`#collection`, `#pipeline`).

### Por qué

Son privados de verdad. No hay riesgo de que el usuario acceda a la pipeline interna directamente. La convención `_` es solo cultural y no impide el acceso. En una librería que busca demostrar ES6+ moderno, usar `#` es la opción correcta.

---

## 9. ¿Por qué division en funciones puras (applyFilters, applyOrderBy, etc.)?

### Decisión

La ejecución de la pipeline delega en funciones puras externas:

```javascript
function applyFilters(data, filters) { ... }
function applyOrderBy(data, op) { ... }
```

En lugar de tener toda la lógica dentro del método `execute()`.

### Por qué

1. **Testeabilidad.** Cada función puede probarse de forma aislada.
2. **Responsabilidad única.** `execute()` orquesta; las funciones auxiliares ejecutan.
3. **Claridad.** El flujo de `execute()` se lee de arriba a abajo: filtrar, ordenar, proyectar, limitar. No hay un bloque switch de 50 líneas.

---

## 10. ¿Qué compromisos se aceptaron entre simplicidad y rendimiento?

| Decisión | Simplicidad | Rendimiento |
|----------|-------------|-------------|
| `Array.filter()` en cada `where()` | Alta — código claro | Medio — O(n) por filtro. Para arrays de millones de elementos, un solo filter con AND combinado sería más rápido |
| Nueva instancia en cada método | Alta — inmutabilidad clara | Bajo — O(n) en la pipeline (no en los datos). Array corto |
| Copy + sort en `orderBy` | Alta — no muta el original | Medio — O(n log n) con copia extra. Aceptable para arrays moderados |
| `JSON.parse` en el playground | Alta — sin dependencias | Bajo — solo ocurre al hacer clic en Execute |
| Parser declarativo del playground | Media — lexer y AST pequeños con operadores explícitos | Alto — no ejecuta JavaScript arbitrario; el lenguaje limitado rechaza sintaxis fuera de la lista permitida |

### Conclusión

En todos los casos se priorizó **simplicidad y claridad sobre micro-optimización**. El Query Engine no está diseñado para procesar millones de registros. Está diseñado para ser legible, predecible y correcto.

El playground no evalúa JavaScript arbitrario. `playground/query-parser.js` tokeniza la consulta, analiza una gramática acotada y evalúa un AST con operadores permitidos; los callbacks creados por el evaluador son internos. El API de la biblioteca conserva `.where(callback)` para consumidores que escriben código de confianza.

Si el proyecto creciera, las optimizaciones serían:
- Combinar múltiples `where()` en una sola función AND
- `orderBy` con comparador sin copia extra (mutación controlada)
- Índices hash para búsquedas por clave específica

Pero ninguna de esas optimizaciones es necesaria hoy.

---

## 11. ¿Por qué implementar un `deepClone` propio en lugar de usar `structuredClone`?

### Contexto

La suite de tests detectó que `execute()` devolvía copias superficiales (`[...this.#collection]`): el array era nuevo, pero los objetos internos seguían siendo las mismas referencias que la colección original. Mutar un campo anidado del resultado (por ejemplo `result[0].address.city = "X"`) mutaba también los datos originales — lo cual incumplía el contrato de inmutabilidad ya documentado en la decisión #2.

### Decisión

1. El Query Engine admite JSON anidado (objetos y arrays dentro de objetos), no solo registros planos.
2. `execute()` devuelve una copia completamente independiente de la colección original, incluidos los valores anidados.
3. La independencia se logra con una función `deepClone(value)` propia, no con `structuredClone`.
4. El alcance de `deepClone` se limita deliberadamente a valores JSON serializables.

### Alcance soportado

| Tipo | Soportado |
|------|-----------|
| Object | ✅ |
| Array | ✅ |
| String | ✅ |
| Number | ✅ |
| Boolean | ✅ |
| null | ✅ |
| Date | ❌ |
| Map / Set | ❌ |
| Function | ❌ |
| Symbol | ❌ |
| WeakMap / WeakSet | ❌ |
| Referencias circulares | ❌ |

### Por qué implementación propia en vez de `structuredClone`

1. **Objetivo del proyecto.** El propósito principal es demostrar competencias del certificado Legacy JavaScript Algorithms and Data Structures (V8). Una implementación propia evidencia recursión y recorrido de estructuras — `structuredClone` oculta ese trabajo detrás de una API nativa.
2. **Alcance controlado.** Limitar el soporte a valores JSON serializables mantiene el código simple y fácil de auditar, en vez de intentar cubrir todos los tipos especiales del lenguaje.
3. **Contexto de producción.** Para un entorno de producción real, `structuredClone` (o una librería especializada) sería preferible por robustez y rendimiento. Esta decisión es específica del objetivo demostrativo del proyecto, no una recomendación general.

### Tests que verifican este contrato

`R15 — Deep clone contract (nested JSON)` en `tests/query-engine.test.js` comprueba que mutar objetos y arrays anidados del resultado no afecta a la colección original, y que las referencias anidadas no se comparten.
