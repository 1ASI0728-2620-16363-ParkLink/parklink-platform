import { useState, type FormEvent } from 'react';
import './publish-space.css';

const features = {
  covered: 'Techado',
  security: 'Vigilancia',
  ev: 'Carga eléctrica',
  accessible: 'Accesible',
};

interface PublishSpaceFormProps {
  apiUrl: string;
  token: string;
  onPublished: () => void;
  onSessionExpired: () => void;
}

export function PublishSpaceForm({
  apiUrl,
  token,
  onPublished,
  onSessionExpired,
}: PublishSpaceFormProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const start = new Date(`${fields.get('start')}-05:00`);
    const end = new Date(`${fields.get('end')}-05:00`);
    setError('');
    setStatus('');

    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start || end <= new Date()) {
      setError('Indica un horario válido. El fin debe ser posterior al inicio y a la hora actual.');
      return;
    }

    const title = String(fields.get('title')).trim();
    const address = String(fields.get('address')).trim();
    const accessInstructions = String(fields.get('accessInstructions')).trim();
    if (title.length < 3 || address.length < 5 || accessInstructions.length < 3) {
      setError('Completa el nombre, la dirección y las instrucciones de acceso.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`${apiUrl}/spaces`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          address,
          description: String(fields.get('description')).trim(),
          latitude: Number(fields.get('latitude')),
          longitude: Number(fields.get('longitude')),
          hourlyRate: Math.round(Number(fields.get('rate')) * 100),
          widthCm: Number(fields.get('width')),
          lengthCm: Number(fields.get('length')),
          accessInstructions,
          features: fields.getAll('features'),
          active: true,
          windows: [{ start: start.toISOString(), end: end.toISOString() }],
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      if (response.status >= 500) throw new Error('Estado de publicación desconocido');
      if (!response.ok) {
        setError('No se pudo publicar el estacionamiento. Revisa los datos e inténtalo de nuevo.');
        return;
      }
      form.reset();
      setStatus(`Se envió «${title}» a revisión. Puedes ver su estado en Mis espacios.`);
      onPublished();
    } catch {
      setError('No se pudo confirmar el envío. Actualiza Mis espacios antes de volver a publicar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="panel publish-space">
      <summary>Crear estacionamiento</summary>
      <p>Completa los datos del espacio y el horario disponible. Los campos son obligatorios salvo los indicados.</p>
      <form onSubmit={submit} aria-busy={saving}>
        <div className="publish-fields">
          <label>Nombre<input name="title" required minLength={3} maxLength={100} /></label>
          <label>Dirección<input name="address" required minLength={5} maxLength={300} /></label>
          <label>Latitud<input name="latitude" type="number" required min="-90" max="90" step="any" placeholder="-12.0464" /></label>
          <label>Longitud<input name="longitude" type="number" required min="-180" max="180" step="any" placeholder="-77.0428" /></label>
          <label>Tarifa por hora (S/)<input name="rate" type="number" required min="0.01" max="10000" step="0.01" /></label>
          <label>Ancho (cm)<input name="width" type="number" required min="100" max="2000" step="1" defaultValue="250" /></label>
          <label>Largo (cm)<input name="length" type="number" required min="200" max="5000" step="1" defaultValue="500" /></label>
          <label>Instrucciones de acceso<input name="accessInstructions" required minLength={3} maxLength={1000} /></label>
          <label>Disponible desde (hora de Lima)<input name="start" type="datetime-local" required /></label>
          <label>Disponible hasta (hora de Lima)<input name="end" type="datetime-local" required /></label>
        </div>
        <label>Descripción (opcional)<textarea name="description" maxLength={2000} rows={2} /></label>
        <fieldset>
          <legend>Características (opcional)</legend>
          <div className="publish-features">
            {Object.entries(features).map(([value, label]) => (
              <label key={value}><input type="checkbox" name="features" value={value} />{label}</label>
            ))}
          </div>
        </fieldset>
        <button type="submit" disabled={saving}>{saving ? 'Enviando…' : 'Publicar estacionamiento'}</button>
        {error && <p role="alert">{error}</p>}
        <p role="status">{status}</p>
      </form>
    </details>
  );
}
