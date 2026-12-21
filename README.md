# ELIOS

> Encuestas de Liderazgo para Instituciones y Organizaciones Sociales

[![CI](https://github.com/Natanael-28/ELIOS/actions/workflows/ci.yml/badge.svg)](https://github.com/Natanael-28/ELIOS/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-5FA04E?logo=node.js&logoColor=white)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208-47A248?logo=mongodb&logoColor=white)](https://mongoosejs.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

API REST para que una institución educativa diseñe encuestas de liderazgo, las
dirija a cursos concretos, recoja las respuestas de sus estudiantes y obtenga
los resultados agregados sin salir de la plataforma.

El problema que resuelve: medir liderazgo en un colegio suele terminar en
formularios sueltos y hojas de cálculo que nadie consolida. ELIOS centraliza el
ciclo completo —diseño, convocatoria, recolección y análisis— con control de
acceso por rol y una bitácora de auditoría de cada acción.

## Tabla de contenido

- [Funcionalidades](#funcionalidades)
- [Arquitectura](#arquitectura)
- [Modelo de datos](#modelo-de-datos)
- [Tecnologías](#tecnologías)
- [Instalación](#instalación)
- [Variables de entorno](#variables-de-entorno)
- [Ejecución](#ejecución)
- [Pruebas](#pruebas)
- [Referencia de la API](#referencia-de-la-api)
- [Decisiones de diseño](#decisiones-de-diseño)
- [Despliegue](#despliegue)
- [Estado del proyecto](#estado-del-proyecto)
- [Licencia](#licencia)

## Funcionalidades

**Autenticación y roles.** Inicio de sesión con JWT y tres perfiles con
alcances distintos:

| Rol | Puede |
|---|---|
| Administrador | Todo el sistema: usuarios, cursos, encuestas, configuración, bitácora e indicadores globales |
| Docente | Crear y publicar sus propias encuestas, gestionar los cursos que tiene asignados y leer los reportes de sus encuestas |
| Estudiante | Ver las encuestas activas dirigidas a sus cursos, responderlas una vez y consultar su historial |

**Gestión académica.** Usuarios con alta, edición, restablecimiento de
contraseña y desactivación lógica; cursos con docente asignado, jornada e
inscripción de estudiantes sin duplicados.

**Encuestas.** Cinco tipos de pregunta (opción única, opción múltiple,
verdadero/falso, escala de 1 a 5 y respuesta abierta), estados de publicación
(`Borrador`, `Programada`, `Activa`, `Finalizada`), cursos destino y fecha
límite.

**Respuestas.** Cada envío se valida contra el estado de la encuesta, su plazo,
la inscripción del estudiante en un curso destino y un envío previo. Además,
cada respuesta se contrasta con el tipo de la pregunta que contesta: la opción
debe existir, la escala debe ser un entero de 1 a 5, el booleano debe ser
booleano y la respuesta abierta no puede venir vacía.

**Reportes.** Tasa de participación sobre estudiantes convocados únicos,
desglose por pregunta adaptado a su tipo (conteos y porcentajes, promedio y
distribución, o el listado de textos), relación de estudiantes pendientes e
indicadores globales de la plataforma.

**Auditoría.** Cada operación relevante queda registrada con usuario, IP y
agente de usuario, con autolimpieza a los 180 días mediante un índice TTL.

## Arquitectura

```
backend/
├── app.js                  Construcción de la aplicación Express y middlewares
├── server.js               Punto de entrada: conecta la base de datos y escucha
├── config/
│   ├── db.js               Conexión a MongoDB con respaldo en memoria
│   └── jwt.js              Resolución centralizada del secreto y la expiración
├── controllers/            Traducción entre HTTP y el dominio
├── services/               Reglas de negocio compartidas entre controladores
├── models/                 Esquemas de Mongoose, validaciones e índices
├── middlewares/            Autenticación, autorización por rol y errores
├── routes/                 Definición de rutas y sus restricciones de acceso
├── utils/                  Token, bitácora, validadores y sembrado inicial
└── tests/                  Pruebas de la API de extremo a extremo
```

El flujo de una petición es `routes → middlewares → controller → model`, con la
capa `services` intercalada donde hay lógica compartida. Los errores no se
devuelven dentro de cada controlador: se delegan con `next(error)` a un
middleware central que traduce los errores de Mongoose (validación, duplicados,
identificadores inválidos) a respuestas uniformes.

Todas las respuestas siguen la misma forma:

```json
{
  "success": true,
  "message": "Texto opcional dirigido al usuario",
  "data": {},
  "pagination": { "totalItems": 0, "totalPages": 0, "currentPage": 1, "limit": 10 }
}
```

## Modelo de datos

```
Institution   configuración única de la institución

User ──────┬── creator ──────> Survey ──── targetCourses ────> Course
           │                      │                               │
           ├── student ──────> Response                        teacher
           │                      │                            students
           └── user ─────────> ActivityLog                        │
                                  └──── survey ───────────────────┘
```

- `Response` lleva un índice compuesto único sobre `(survey, student)`, de modo
  que la restricción de un envío por estudiante vive en la base de datos y no
  solo en el código.
- `Survey` y `Course` usan borrado lógico (`isDeleted` y `status`) para no
  romper la trazabilidad de las respuestas ya registradas.

## Tecnologías

Node.js, Express 4, MongoDB con Mongoose 8, JSON Web Tokens y bcrypt para el
hash de contraseñas. Helmet, CORS y compresión en la capa HTTP, Morgan como
registro de desarrollo y el runner de pruebas nativo de Node junto a
`mongodb-memory-server` para las pruebas.

## Instalación

```bash
git clone https://github.com/Natanael-28/ELIOS.git
cd ELIOS
npm install
cp .env.example .env
```

Requiere Node.js 22 o superior. MongoDB es opcional en desarrollo: si no hay una
instancia disponible, la aplicación levanta una base de datos en memoria y
siembra un administrador inicial automáticamente.

## Variables de entorno

| Variable | Descripción | Valor por defecto |
|---|---|---|
| `PORT` | Puerto de escucha del servidor | `5000` |
| `NODE_ENV` | Entorno de ejecución | `development` |
| `MONGO_URI` | Cadena de conexión a MongoDB | base de datos en memoria |
| `JWT_SECRET` | Secreto de firma de los tokens | secreto de desarrollo |
| `JWT_EXPIRE` | Vigencia del token | `30d` |
| `FRONTEND_URL` | Origen permitido por CORS | `*` |

`JWT_SECRET` es obligatoria en producción: si no está definida con
`NODE_ENV=production`, el servidor se niega a arrancar en lugar de firmar los
tokens con un valor embebido en el código.

## Ejecución

```bash
npm run dev
```

```bash
npm start
```

```bash
npm run seed
```

`npm run seed` crea el administrador inicial contra una base de datos
persistente. La contraseña por defecto debe cambiarse tras el primer acceso.

Comprobación rápida de que el servidor responde:

```bash
curl http://localhost:5000/api/v1/health
```

## Pruebas

```bash
npm test
```

La suite levanta la aplicación en un puerto efímero contra una base de datos en
memoria y recorre el flujo completo de la plataforma: autenticación, alta de
usuarios con rechazo de duplicados y roles inexistentes, creación de cursos con
verificación del rol del docente, inscripción sin duplicados, publicación de
encuestas, validación de respuestas por tipo de pregunta, bloqueo del segundo
envío, bloqueo del cuestionario cuando ya hay respuestas, cifras de los reportes
y control de acceso por rol. No necesita servicios externos ni paquetes
adicionales.

## Referencia de la API

Ruta base: `/api/v1`. Salvo el chequeo de salud y el inicio de sesión, todos los
endpoints requieren la cabecera `Authorization: Bearer <token>`.

### Autenticación

| Método | Endpoint | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/health` | Público | Estado de la API |
| `POST` | `/auth/login` | Público | Inicia sesión y entrega el token |
| `GET` | `/auth/me` | Autenticado | Perfil del usuario actual |
| `PUT` | `/auth/profile` | Autenticado | Actualiza el perfil propio |

### Usuarios

| Método | Endpoint | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/users` | Administrador | Listado con filtros `role`, `status` y `search` |
| `POST` | `/users` | Administrador | Registra un usuario |
| `GET` | `/users/:id` | Administrador | Detalle de un usuario |
| `PUT` | `/users/:id` | Administrador | Actualiza nombre, correo, rol o avatar |
| `PATCH` | `/users/:id/password` | Administrador | Restablece la contraseña |
| `PATCH` | `/users/:id/status` | Administrador | Activa o desactiva la cuenta |

### Cursos

| Método | Endpoint | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/courses` | Administrador, Docente | Listado con filtros `status`, `jornada` y `grado` |
| `POST` | `/courses` | Administrador | Crea un curso y le asigna docente |
| `GET` | `/courses/:id` | Administrador, Docente | Detalle con docente y estudiantes |
| `PUT` | `/courses/:id` | Administrador | Actualiza los datos del curso |
| `PATCH` | `/courses/:id/status` | Administrador | Activa o desactiva el curso |
| `POST` | `/courses/:id/students` | Administrador, Docente | Inscribe estudiantes |
| `DELETE` | `/courses/:id/students/:studentId` | Administrador, Docente | Retira un estudiante |

### Encuestas

| Método | Endpoint | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/surveys` | Autenticado | Listado filtrado según el rol del solicitante |
| `POST` | `/surveys` | Administrador, Docente | Crea una encuesta en borrador |
| `GET` | `/surveys/:id` | Autenticado | Detalle con el cuestionario |
| `PUT` | `/surveys/:id` | Administrador, Docente autor | Actualiza la encuesta |
| `PATCH` | `/surveys/:id/status` | Administrador, Docente autor | Cambia el estado de publicación |
| `DELETE` | `/surveys/:id` | Administrador, Docente autor | Eliminación lógica |

### Respuestas

| Método | Endpoint | Acceso | Descripción |
|---|---|---|---|
| `POST` | `/responses` | Estudiante | Registra las respuestas de una encuesta |
| `GET` | `/responses/me` | Estudiante | Historial propio |
| `GET` | `/responses/survey/:surveyId` | Administrador, Docente autor | Respuestas de una encuesta |

### Reportes, configuración y bitácora

| Método | Endpoint | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/reports/overview` | Administrador | Indicadores globales |
| `GET` | `/reports/surveys/:surveyId` | Administrador, Docente autor | Participación y desglose por pregunta |
| `GET` | `/reports/surveys/:surveyId/pending` | Administrador, Docente autor | Estudiantes que faltan por responder |
| `GET` | `/config` | Autenticado | Configuración institucional |
| `PUT` | `/config` | Administrador | Actualiza la configuración |
| `GET` | `/logs` | Administrador | Bitácora de auditoría paginada |

### Ejemplo

```bash
# Iniciar sesión
curl -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@elios.edu.co","password":"eliosadmin123"}'

# Consultar el reporte de una encuesta
curl http://localhost:5000/api/v1/reports/surveys/<id> \
  -H "Authorization: Bearer <token>"
```

## Decisiones de diseño

**Borrado lógico en lugar de borrado físico.** Eliminar un usuario o una
encuesta dejaría respuestas y registros de auditoría apuntando a documentos
inexistentes, así que las bajas se marcan con una bandera y las consultas las
filtran.

**El cuestionario se congela al recibir la primera respuesta.** Permitir editar
preguntas de una encuesta ya respondida haría que los reportes agruparan valores
bajo identificadores que ya no existen. La API responde `409` en ese caso.

**Validación repartida según quién puede expresarla.** Los campos obligatorios y
los enumerados viven en el esquema de Mongoose y el middleware de errores los
traduce. Solo se valida a mano lo que el esquema no puede expresar: que una
pregunta de selección tenga al menos dos opciones, que el valor respondido
corresponda al tipo de su pregunta, o que el usuario asignado a un curso tenga
efectivamente el rol de docente.

**Capa de servicios solo donde hay reuso real.** `userService` existe porque la
edición del perfil propio y la administración de usuarios comparten reglas. Los
demás módulos resuelven en el controlador en vez de arrastrar una capa vacía por
simetría.

**Respaldo en memoria para el arranque.** El proyecto corre recién clonado sin
instalar MongoDB, lo que facilita revisarlo. La conexión real toma precedencia
siempre que `MONGO_URI` apunte a una instancia disponible.

## Despliegue

El repositorio incluye un blueprint de Render (`render.yaml`) que publica la API
desde el `Dockerfile` de la raíz. En Render: **New → Blueprint**, apuntando a
este repositorio.

La única variable que hay que aportar es `MONGO_URI`. El plan gratuito de
[MongoDB Atlas](https://www.mongodb.com/cloud/atlas) (512 MB, sin tarjeta)
alcanza de sobra; recuerde autorizar el acceso desde cualquier IP en *Network
Access*, porque la IP de salida de Render no es fija. `JWT_SECRET` lo genera
Render solo, así que nunca aparece en el código.

Con la API desplegada, cree el administrador inicial ejecutando el sembrador una
vez desde la consola del servicio:

```bash
npm run seed
```

La raíz del servicio sirve una portada con la referencia de endpoints y el
estado del servicio en vivo; la API cuelga de `/api/v1`.

**En producción la aplicación no arranca sin una base de datos real.** El
respaldo en memoria que facilita el desarrollo local queda desactivado cuando
`NODE_ENV=production`: servir una base que se vacía en cada reinicio, y hacerlo
en silencio, es peor que no arrancar.

Una advertencia sobre el plan gratuito de Render: el servicio se suspende tras
un rato sin tráfico, de modo que la primera petición después de una pausa puede
tardar cerca de un minuto.

Para desplegar en otra plataforma basta el `Dockerfile`: escucha en `$PORT`,
corre como usuario sin privilegios y trae un healthcheck contra
`/api/v1/health`.

## Estado del proyecto

Este repositorio contiene la API y una portada estática que documenta sus
endpoints y muestra el estado del servicio. El cliente web completo —las
pantallas para administrar encuestas y responderlas— es el siguiente paso, y se
servirá desde `frontend/` a través del middleware que ya está dispuesto.

## Licencia

Distribuido bajo la licencia MIT. Consulte el archivo [LICENSE](LICENSE).
