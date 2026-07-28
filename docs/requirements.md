# Requirements Specification

> **Archivo:** `docs/requirements.md`
> **Fecha:** 2026-07-28
> **Propósito:** Especificación medible de todos los requisitos del Query Engine.

---

## R01 — Entry point

La función `query()` recibe un array de objetos y devuelve una instancia del Query Engine.

```javascript
const q = query(users);
// q es una instancia de Query
```

| Criterio | Valor |
|----------|-------|
| Entrada | `Array<Object>` |
| Salida | Instancia de `Query` |
| Error si no es array | `TypeError` |

---

## R02 — Filtrado con `where()`

El método `where()` recibe una función predicado y filtra los elementos.

```javascript
query(users).where(user => user.age >= 18);
```

| Criterio | Valor |
|----------|-------|
| Entrada | `Function` que recibe un elemento y devuelve `boolean` |
| Comportamiento | Solo incluye elementos donde el predicado retorna `true` |
| Error si no es función | `TypeError` |

---

## R03 — Múltiples `where()` (AND lógico)

Múltiples llamadas a `where()` se combinan con AND. Un elemento debe pasar todos los filtros.

```javascript
query(users)
    .where(u => u.age >= 18)
    .where(u => u.country === "MX");
// Equivalente a: u.age >= 18 && u.country === "MX"
```

| Criterio | Valor |
|----------|-------|
| Combinación | AND (todos los predicados deben cumplirse) |
| Orden | Se aplican en el orden en que se añadieron |

---

## R04 — Ordenación con `orderBy()`

El método `orderBy()` ordena los resultados por una clave, en orden ascendente o descendente.

```javascript
query(users).orderBy("age");
query(users).orderBy("age", "desc");
```

| Criterio | Valor |
|----------|-------|
| Primer parámetro | `String` — nombre de la clave de ordenación |
| Segundo parámetro | `String` — `"asc"` (default) o `"desc"` |
| Error si el primer parámetro no es string | `TypeError` |
| Error si el segundo parámetro no es `"asc"` o `"desc"` | `TypeError` |
| Elementos con valores `null`/`undefined` | Se ordenan al final (consistente con sort por string) |

---

## R05 — Proyección con `select()`

El método `select()` elige qué campos incluir en el resultado.

```javascript
query(users).select(["name", "age"]);
// Cada elemento del resultado solo tiene {name, age}
```

| Criterio | Valor |
|----------|-------|
| Entrada | `Array<String>` — lista de campos a incluir |
| Error si no es array | `TypeError` |
| Error si algún elemento no es string | `TypeError` |
| Claves que no existen | Se omiten (no aparecen en el resultado) |

---

## R06 — Límite con `limit()`

El método `limit()` restringe el número de elementos en el resultado.

```javascript
query(users).limit(10);
```

| Criterio | Valor |
|----------|-------|
| Entrada | `Number` entero positivo |
| Error si no es número | `TypeError` |
| Error si es negativo o cero | `RangeError` |
| Error si no es entero | `TypeError` |
| Si el resultado tiene menos elementos que el límite | Se devuelven todos |

---

## R07 — Ejecución con `execute()`

El método `execute()` ejecuta todas las operaciones almacenadas y devuelve el resultado.

```javascript
const result = query(users).where(u => u.age >= 18).execute();
// result es un nuevo array con los elementos filtrados
```

| Criterio | Valor |
|----------|-------|
| Sin operaciones | Devuelve una copia del array original |
| Con operaciones | Las aplica en orden y devuelve el resultado |
| Salida | Nuevo `Array` (nunca muta el original) |

---

## R08 — Ejecución diferida (Lazy)

Las operaciones no se ejecutan hasta que se invoca `execute()`.

```javascript
const q = query(users).where(u => u.age >= 18);
// En este punto no se ha iterado users

const result = q.execute();
// Aquí se ejecuta todo
```

| Criterio | Valor |
|----------|-------|
| Los métodos `where`, `orderBy`, `select`, `limit` | Solo almacenan la operación |
| `execute()` | Ejecuta la pipeline completa |
| Sin `execute()` | No hay procesamiento |

---

## R09 — Inmutabilidad

Cada método devuelve una nueva instancia. No modifica la instancia anterior.

```javascript
const q1 = query(users).where(u => u.age >= 18);
const q2 = q1.orderBy("age");

// q1 no tiene orderBy, solo where
// q2 tiene where + orderBy
```

| Criterio | Valor |
|----------|-------|
| `where()` | Devuelve nueva instancia |
| `orderBy()` | Devuelve nueva instancia |
| `select()` | Devuelve nueva instancia |
| `limit()` | Devuelve nueva instancia |
| El array original | Nunca se modifica |

---

## R10 — Inmutabilidad en el resultado

`execute()` devuelve un nuevo array con nuevos objetos. No modifica ni referencia el original.

```javascript
const result = query(users).execute();
result[0].name = "Modificado";
// users[0].name no cambia
```

| Criterio | Valor |
|----------|-------|
| Array devuelto | Nueva referencia |
| Objetos devueltos | Nuevos objetos (shallow copy) |

---

## R11 — Colección vacía

Si la colección original está vacía, todas las operaciones devuelven un array vacío.

```javascript
const result = query([]).where(u => u.age > 0).execute();
// result === []
```

---

## R12 — Sin operaciones

Si no se añade ninguna operación, `execute()` devuelve una copia superficial del array original.

```javascript
const result = query(users).execute();
// result es una copia superficial (shallow copy) de users
```

---

## R13 — Encadenamiento completo

Todas las operaciones deben poder encadenarse en cualquier orden.

```javascript
query(users)
    .where(u => u.age >= 18)
    .orderBy("age", "desc")
    .select(["name"])
    .limit(5)
    .execute();
```

| Criterio | Valor |
|----------|-------|
| Orden de ejecución | `where` → `orderBy` → `select` → `limit` |
| Orden de encadenamiento | El usuario puede llamarlos en cualquier orden (el motor los ejecuta en el orden correcto) |

---

## R14 — Manejo de errores

Todos los errores deben ser instancias de tipos JavaScript estándar (`TypeError`, `RangeError`).

| Condición | Error |
|-----------|-------|
| `query("no es array")` | `TypeError` |
| `where("no es función")` | `TypeError` |
| `orderBy(123)` | `TypeError` |
| `orderBy("age", "invalid")` | `TypeError` |
| `select("no es array")` | `TypeError` |
| `select([1, 2, 3])` | `TypeError` |
| `limit("no es número")` | `TypeError` |
| `limit(-1)` | `RangeError` |
| `limit(3.5)` | `TypeError` |

---

## R15 — Exportación ES Module

La librería se exporta como ES Module.

```javascript
import { query } from './src/query-engine.js';
```

---

## R16 — Playground web

Existe un archivo HTML en `playground/index.html` que:

- [ ] Permite editar un dataset JSON
- [ ] Permite escribir una consulta usando la API del Query Engine
- [ ] Muestra la pipeline de operaciones en orden
- [ ] Muestra el resultado JSON
- [ ] Muestra errores de forma legible
- [ ] Funciona sin servidor (abriendo el archivo localmente)
