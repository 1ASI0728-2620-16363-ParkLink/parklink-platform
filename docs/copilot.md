# LINK: interpretación y confirmación

Abra LINK con un doble toque en la pantalla principal autenticada o con el botón del asistente. Puede escribir o dictar un mensaje y elegir el horario de reserva.

## De la solicitud a la intención

1. El móvil envía texto, ubicación y horario a `POST /copilot/chat`. `/link/chat` es un alias.
2. El [controlador](../services/conversational-agent-service/src/interface/controller.ts) delega en [Copilot](../services/conversational-agent-service/src/application/copilot.ts), que comprueba la sesión, recupera hasta seis turnos y usa el [adaptador NVIDIA NIM](../services/conversational-agent-service/src/infrastructure/nvidia.ts).
3. Nemotron devuelve una intención. [`IntentSchema`](../services/conversational-agent-service/src/domain/intent.ts) valida búsqueda, reserva, consulta de reservas, pago, cancelación o aclaración. El modelo no ejecuta herramientas ni determina importes o resultados de pago.
4. El backend consulta los servicios de ParkLink y devuelve resultados o una propuesta. La memoria de conversación está asociada a la cuenta y, después de un turno exitoso, la sesión caduca tras 24 horas de inactividad.

## De la propuesta a la reserva

La propuesta identifica al usuario, la acción, el recurso, el importe y la revisión aplicable. Caduca a los cinco minutos. Tras revisar el importe, el usuario puede autorizarla por voz, por texto o con el botón. La app usa `POST /copilot/confirm/:id`; el backend registra el consumo de la autorización y el comando en la misma transacción.

El servicio de Reservas consume el comando por [RabbitMQ](../infrastructure/rabbitmq/README.md). Cuando Pagos publica la autorización, Reservas puede confirmar la plaza. La app consulta el resultado con `GET /copilot/commands/:id` y verifica el estado de la reserva. Los pagos de la demo usan un proveedor de prueba.

## Configuración

Configure `NVIDIA_API_KEY` en el entorno del servicio. `LINK_ENABLED` habilita LINK; `LINK_INFERENCE_ENABLED` habilita las llamadas al modelo. `NVIDIA_API_URL` y `NVIDIA_MODEL` permiten configurar el proveedor y el modelo. `GET /link/status` informa su configuración y `node scripts/copilot-smoke.mjs` comprueba el flujo local.
