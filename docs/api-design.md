# API Design

> **Archivo:** `docs/api-design.md`
> **Fecha:** 2026-07-28
> **Fase:** A1 — API Design (congelado antes de implementación)
> **Propósito:** Definir la superficie pública de la librería antes de escribir código.

---

## 1. Entry point

```javascript
import { query } from './src/query-engine.js';

query(collection);
```

| Parámetro | Tipo | Obligatorio | Descripción |
|-----------|------|-------------|-------------|
| `collection` | `Array<Object>` | Sí | Array de objetos a consultar |

**Returns:** `Query` — instancia del Query Engine.

**Throws:** `TypeError` si `collection` no es un array.

---

## 2. Clase `Query`

### 2.1 `where(predicate)`

Añade un filtro a la pipeline. Múltiples `where()` se combinan con AND.

```javascript
query(users).where(user => user.age >= 18);
query(users)
    .where(user => user.age >= 18)
    .where(user => user.country === 'MX');
```

| Parámetro | Tipo | Obligatorio | Descripción |
|-----------|------|-------------|-------------|
| `predicate` | `(item: Object) => boolean` | Sí | Función que recibe un elemento y devuelve `true` si debe incluirse |

**Returns:** `Query` — nueva instancia con el filtro añadido.

**Throws:** `TypeError` si `predicate` no es una función.

### 2.2 `orderBy(key, direction = 'asc')`

Ordena los resultados por una clave.

```javascript
query(users).orderBy('age');
query(users).orderBy('age', 'desc');
query(users).orderBy('name', 'asc');
```

| Parámetro | Tipo | Obligatorio | Descripción |
|-----------|------|-------------|-------------|
| `key` | `String` | Sí | Clave por la que ordenar |
| `direction` | `'asc' \| 'desc'` | No | Dirección de ordenación. Default: `'asc'` |

**Returns:** `Query` — nueva instancia con la ordenación añadida.

**Throws:**
- `TypeError` si `key` no es string
- `TypeError` si `direction` no es `'asc'` o `'desc'`

### 2.3 `select(keys)`

Proyecta solo los campos especificados.

```javascript
query(users).select(['name', 'age']);
query(users).select(['name']);
```

| Parámetro | Tipo | Obligatorio | Descripción |
|-----------|------|-------------|-------------|
| `keys` | `Array<String>` | Sí | Lista de campos a incluir en el resultado |

**Returns:** `Query` — nueva instancia con la proyección añadida.

**Throws:**
- `TypeError` si `keys` no es un array
- `TypeError` si algún elemento de `keys` no es string

### 2.4 `limit(n)`

Limita el número de elementos del resultado.

```javascript
query(users).limit(10);
```

| Parámetro | Tipo | Obligatorio | Descripción |
|-----------|------|-------------|-------------|
| `n` | `Number` | Sí | Número máximo de elementos a devolver |

**Returns:** `Query` — nueva instancia con el límite añadido.

**Throws:**
- `TypeError` si `n` no es un número
- `TypeError` si `n` no es un entero
- `RangeError` si `n <= 0`

### 2.5 `execute()`

Ejecuta toda la pipeline y devuelve el resultado.

```javascript
const result = query(users)
    .where(u => u.age >= 18)
    .orderBy('age', 'desc')
    .select(['name', 'country'])
    .limit(5)
    .execute();
```

**Returns:** `Array<Object>` — nuevo array con los resultados.

---

## 3. Pipeline interna

El motor mantiene una lista ordenada de operaciones. Cada método añade una operación al final de la lista.

### 3.1 Orden de ejecución

Independientemente del orden en que el usuario encadene los métodos, la ejecución sigue este orden:

1. **Filtros** (`where`) — se aplican primero, reduciendo el conjunto de datos
2. **Ordenación** (`orderBy`) — se ordena el conjunto filtrado
3. **Proyección** (`select`) — se proyectan campos sobre el conjunto ordenado
4. **Límite** (`limit`) — se trunca el resultado final

Esto es óptimo porque:
- Filtrar primero reduce el trabajo de las operaciones posteriores
- La proyección después de la ordenación permite que `orderBy` acceda a campos que quizás no estarían en el `select`

### 3.2 Validación en el momento

Los parámetros se validan en el momento de la llamada al método (no en `execute()`). Esto permite que los errores se capturen cerca de su origen.

Ejemplo:
```javascript
// TypeError aquí, no en execute()
const q = query(users).limit(-1);
```

### 3.3 Pipeline interna

```javascript
// Representación interna
[
  { type: 'where', predicate: fn },
  { type: 'where', predicate: fn },
  { type: 'orderBy', key: 'age', direction: 'desc' },
  { type: 'select', keys: ['name'] },
  { type: 'limit', n: 5 },
]
```

---

## 4. Inmutabilidad

Cada método retorna una **nueva instancia** de `Query`. La instancia original no se modifica.

```javascript
const q1 = query(users).where(u => u.age >= 18);
const q2 = q1.orderBy('age');
const q3 = q1.limit(5);

// q1: [where]
// q2: [where, orderBy]
// q3: [where, limit]
// Las tres son independientes
```

Esto permite:
- Reutilizar consultas base
- Componer variantes sin efectos secundarios
- Razonar sobre el código sin sorpresas

---

## 5. Diagrama de flujo

```
query(collection)
    │
    ▼
┌─────────────────┐
│  Nueva instancia │  ← Almacena referencia al array original
│  Query           │     (sin copiar, sin iterar)
│  pipeline: []    │
└────────┬────────┘
         │
    .where(predicate)
         │
         ▼
┌─────────────────┐
│  Nueva instancia │  ← Valida parámetros en el momento
│  Query           │     pipeline: [...prev, {type:'where', ...}]
└────────┬────────┘
         │
    .orderBy(key, dir)
         │
         ▼
    ... (mismo patrón)
         │
    .execute()
         │
         ▼
┌──────────────────────────────────────┐
│  1. Copia superficial del array      │
│  2. Aplica filtros (where[])         │
│  3. Aplica ordenación (orderBy)      │
│  4. Aplica proyección (select)       │
│  5. Aplica límite (limit)            │
│  6. Devuelve nuevo array             │
└──────────────────────────────────────┘
```

---

## 6. Casos de uso típicos

### 6.1 Consulta básica

```javascript
query(users)
    .where(u => u.active)
    .execute();
// → usuarios activos
```

### 6.2 Consulta completa

```javascript
query(products)
    .where(p => p.price > 10)
    .where(p => p.inStock)
    .orderBy('price', 'asc')
    .select(['name', 'price'])
    .limit(20)
    .execute();
// → 20 productos en stock con precio > 10, ordenados por precio
```

### 6.3 Reutilización de base

```javascript
const activeUsers = query(users).where(u => u.active);

const adults = activeUsers.where(u => u.age >= 18).execute();
const minors = activeUsers.where(u => u.age < 18).execute();
```

### 6.4 Solo copia

```javascript
const copy = query(users).execute();
// copy es un nuevo array con los mismos objetos
```

---

## 7. Casos límite

### 7.1 Colección vacía

```javascript
query([]).where(u => u.age > 0).execute();
// → []
```

### 7.2 Sin operaciones

```javascript
query(users).execute();
// → Copia superficial de users
```

### 7.3 Elementos con valores nulos

```javascript
query([{name: 'A'}, {name: null}, {}])
    .orderBy('name')
    .execute();
// → [{name: 'A'}, {name: null}, {}]
// null y undefined se ordenan al final
```

### 7.4 Claves que no existen en select

```javascript
query([{name: 'A', age: 25}])
    .select(['name', 'nonexistent'])
    .execute();
// → [{name: 'A'}]
```

---

## 8. Exports

```javascript
// src/query-engine.js
export { query };
```
