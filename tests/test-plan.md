# Query Engine — Test Suite

> **Archivo:** `tests/query-engine.test.js`
> **Propósito:** Validar el comportamiento público del Query Engine.
> **Ejecución:** `node tests/query-engine.test.js`

## Casos de prueba

### R01 — Entry point
- `query([1, 2, 3])` debe devolver una instancia con métodos
- `query("not array")` debe lanzar TypeError

### R02 — where()
- `where(u => u.age >= 18)` debe filtrar
- `where("not function")` debe lanzar TypeError

### R03 — Múltiples where() (AND)
- Dos `where()` consecutivos deben combinar con AND
- Un elemento que pase el primero pero no el segundo no debe aparecer

### R04 — orderBy()
- `orderBy("age")` ordena ascendente por defecto
- `orderBy("age", "desc")` ordena descendente
- `orderBy(123)` debe lanzar TypeError
- `orderBy("age", "invalid")` debe lanzar TypeError

### R05 — select()
- `select(["name"])` debe proyectar solo el campo name
- `select("not array")` debe lanzar TypeError
- `select(["valid", 123])` debe lanzar TypeError
- Claves que no existen deben omitirse

### R06 — limit()
- `limit(5)` debe limitar a 5 elementos
- `limit("not number")` debe lanzar TypeError
- `limit(-1)` debe lanzar RangeError
- `limit(3.5)` debe lanzar TypeError
- `limit(0)` debe lanzar RangeError
- Si hay menos elementos que el límite, devuelve todos

### R07 — execute()
- Sin operaciones devuelve copia
- Con operaciones devuelve resultado procesado

### R08 — Ejecución diferida
- `where()` sin `execute()` no debe procesar nada
- Llamar a `execute()` debe procesar

### R09 — Inmutabilidad
- `q1.where(...)` no modifica `q1`
- `q1.orderBy(...)` no modifica `q1`
- `q1.select(...)` no modifica `q1`
- `q1.limit(...)` no modifica `q1`

### R10 — Inmutabilidad resultado
- Modificar un elemento del resultado no afecta al original
- `execute()` devuelve nuevo array

### R11 — Colección vacía
- `query([]).where(...).execute()` devuelve []

### R12 — Sin operaciones
- `query(users).execute()` devuelve shallow copy

### R13 — Encadenamiento completo
- Cadena completa: where → orderBy → select → limit

### R14 — Manejo de errores
- Todos los errores son TypeError o RangeError

### Pipeline order
- `select` antes de `orderBy` en el encadenamiento debe ejecutarse en el orden correcto (where → orderBy → select → limit)
