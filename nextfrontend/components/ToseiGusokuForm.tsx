'use client';

import { Fragment, useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useMetaPixel } from '@adkit/meta-pixel-next';
import { MOCK_BENEFITS } from '@/lib/types';
import { KYU_OPTIONS } from '@/lib/curriculum/kyu-options';
import { TIPOS_SANGRE, TALLAS_ROPA, HORAS_SUENO, TIEMPO_PANTALLAS, RESPONSABILIDADES_CASA, ESTADO_CIVIL_HOGAR, INFLUENCIA_INSCRIPCION, OBJETIVO_PRINCIPAL, NIVEL_ESTRES, MANEJO_FRUSTRACION, REACCION_CRITICA, SI_NO_VE_RESULTADOS, TIEMPO_ARTE_MARCIAL, CUANDO_ARTE_MARCIAL, soloDigitos, esCedulaValida, esEmailValido, validarArchivo, validarArchivoBasico, esAlturaValida, esFechaNacimientoValida, fechaMaximaNacimiento, EDAD_MINIMA_ANIOS } from '@/lib/enrollment-validation';
import { comprimirImagen } from '@/lib/image-compression';
import { MAX_FILE_SIZE_MB } from '@/lib/file-validation';
import type { DocumentKey } from '@/lib/enrollment-documents';
import { Award, BrainCircuit, Flame, ShieldAlert, HeartHandshake, FileText, ChevronDown, CheckCircle2 } from 'lucide-react';
import TerminosLegales from '@/components/TerminosLegales';
import PrivacidadDeDatos from '@/components/PrivacidadDeDatos';
import { DatePicker } from '@/components/ui/date-picker';

const heroImageDesktop = '/assets/BannerbgHero19080x1080.webp';
const LogoCuadradoBlanco = '/assets/LogoCuadradoBlanco.svg';

// Margen de tolerancia (px) para considerar que se llegó al final de un documento.
const READ_THRESHOLD = 24;

// Convierte la respuesta de error del servidor en un mensaje legible. El caso
// 413 (cuerpo demasiado grande) se trata aparte porque la plataforma responde
// con texto plano en vez del JSON habitual.
async function describirErrorRespuesta(response: Response, prefijo: string): Promise<string> {
  if (response.status === 413) {
    return `${prefijo}: los archivos son demasiado grandes. Sube fotos más livianas o archivos más pequeños e inténtalo nuevamente.`;
  }
  let detail = '';
  let code = '';
  try {
    const raw = (await response.text()).trim();
    if (raw) {
      try {
        const data = JSON.parse(raw) as { error?: string; message?: string; code?: string };
        detail = (typeof data?.error === 'string' && data.error.trim())
          || (typeof data?.message === 'string' && data.message.trim())
          || '';
        if (typeof data?.code === 'string') code = data.code;
      } catch {
        if (!raw.startsWith('<')) detail = raw.slice(0, 180);
      }
    }
  } catch { /* ignore */ }
  const label = code ? `${prefijo} [${code}]` : prefijo;
  return `${label}: ${detail || `el servidor respondió con un error ${response.status}`}. Inténtalo nuevamente.`;
}

// ===== Mensajes de validación "en vivo" (se muestran junto al campo) =====
const mensajeEmail = (value: string) =>
  !value.trim() ? 'Campo requerido' : esEmailValido(value) ? '' : 'Ingresa un correo válido (ej: nombre@correo.com)';

const mensajeTelefono = (value: string) => {
  const digitos = soloDigitos(value).length;
  if (digitos === 0) return 'Campo requerido';
  if (digitos < 10 || digitos > 15) return `El teléfono debe tener entre 10 y 15 dígitos (tiene ${digitos}).`;
  return '';
};

const mensajeAltura = (value: string) =>
  !value.trim() ? 'Campo requerido' : esAlturaValida(value) ? '' : 'Ingresa una altura válida entre 50 y 250 cm.';

const mensajeCedula = (value: string) => {
  const digitos = soloDigitos(value).length;
  if (digitos === 0) return 'Campo requerido';
  if (digitos !== 11) return `La cédula debe tener 11 dígitos (tiene ${digitos}).`;
  return '';
};

const mensajeFechaNacimiento = (value: string) =>
  !value ? 'Campo requerido' : esFechaNacimientoValida(value) ? '' : `Debe tener al menos ${EDAD_MINIMA_ANIOS} años.`;

// El correo del hijo es opcional: vacío se acepta, pero si se escribe debe ser válido.
const mensajeEmailOpcional = (value: string) =>
  !value.trim() ? '' : esEmailValido(value) ? '' : 'Ingresa un correo válido (ej: nombre@correo.com)';

// ========== TIPOS ==========
type Hijo = {
  id: string;
  nombre: string;
  fechaNacimiento: string;
  sexo: string;
  tipoSangre: string;
  altura: string;
  tallaPantalon: string;
  tallaCamiseta: string;
  practicoKarate: 'no' | 'si' | '';
  kyu: string;
  email: string;
  foto: File | null;
  fotoPreview: string;
  partidaNacimiento: File | null;
  partidaPreview: string;
  pasaporte: File | null;
  pasaportePreview: string;
  // Hábitos y bienestar (solo menores)
  horasSueno: string;
  tiempoPantallas: string;
  practicaOtrosDeportes: string;
  otrosDeportesDetalle: string;
  apoyoPsicologico: string;
  apoyoPsicologicoDetalle: string;
  condicionMedica: string;
  responsabilidadesCasa: string[];
};

type FormData = {
  tipoRegistro: 'ninguno' | 'adulto' | 'menor' | 'familiar';
  // Adulto / Tutor
  relacionTutor: string;
  nombreAdulto: string;
  fechaNacimientoAdulto: string;
  sexoAdulto: string;
  tipoSangreAdulto: string;
  alturaAdulto: string;
  tallaPantalonAdulto: string;
  tallaCamisetaAdulto: string;
  direccionAdulto: string;
  cedula: string;
  practicoKarateAdulto: 'no' | 'si' | '';
  kyuAdulto: string;
  fotoAdulto: File | null;
  fotoAdultoPreview: string;
  cedulaAdulto: File | null;
  pasaporteAdulto: File | null;
  cedulaAdultoPreview: string;
  pasaporteAdultoPreview: string;
  telefonoContacto: string;
  email: string;
  // Menor
  hijos: Hijo[];
  nombreMadre: string;
  telefonoMadre: string;
  nombrePadre: string;
  telefonoPadre: string;
  direccionPadres: string;
  // Comunes (paso 2 / hábitos)
  motivoInscripcion: string;
  expectativas6Meses: string;
  interesNino: string;
  horasPractica: string;
  espacioCasa: string;
  compromisoDiario: string;
  asistenciaPadre: string;
  metodoMotivacion: string[];
  otroMetodoMotivacion: string;
  razonesKarate: string[];
  otraRazon: string;
  compromisoObstaculos: string;
  otroCompromiso: string;
  // Adulto (hábitos y bienestar)
  estadoCivilHogar: string[];
  personasACargo: string;
  personasACargoDetalle: string;
  practicaDeporte: string;
  practicaDeporteDetalle: string;
  condicionMedicaAdulto: string;
  medicamentos: string;
  medicamentosDetalle: string;
  apoyoPsicologicoAdulto: string;
  apoyoPsicologicoAdultoDetalle: string;
  horasSuenoAdulto: string;
  tiempoPantallasAdulto: string;
  nivelEstres: string;
  manejoFrustracion: string;
  reaccionCritica: string;
  motivoPractica: string;
  expectativasAdulto6Meses: string;
  porQueAhora: string;
  influenciaInscripcion: string[];
  siNoVeResultados: string;
  imagenKarate: string;
  disposicionEtiqueta: string;
  objetivoPrincipal: string[];
  queEsperaInstructor: string;
  otrasArtesMarciales: string;
  otrasArtesMarcialesDetalle: string;
  tiempoPracticaArteMarcial: string;
  cuandoPracticoArteMarcial: string;
  // Políticas
  aceptoPago: boolean;
  aceptoMultas: boolean;
  aceptoPagosParciales: boolean;
  aceptoPagoIninterrumpido: boolean;
  aceptoDerechoAdmision: boolean;
  aceptoPoliticas: boolean;
  aceptoTerminos: boolean;
  aceptoPrivacidad: boolean;
};

type FormErrors = Partial<{ [K in Exclude<keyof FormData, 'hijos'>]: string }> & {
  hijos?: Array<Record<string, string>>;
};

// ========== HELPERS ==========
const getBenefitIcon = (iconName: string) => {
  switch (iconName) {
    case 'BrainCircuit': return <BrainCircuit className="w-8 h-8" />;
    case 'Flame': return <Flame className="w-8 h-8" />;
    case 'ShieldAlert': return <ShieldAlert className="w-8 h-8" />;
    case 'HeartHandshake': return <HeartHandshake className="w-8 h-8" />;
    default: return <BrainCircuit className="w-8 h-8" />;
  }
};

const generarId = () => Math.random().toString(36).substr(2, 9);

// ========== COMPONENTE DRAG & DROP ==========
const FileDropZone = ({ label, files, previews, error, accept, multiple, hint, onFiles, onRemove }: {
  label: string;
  files: File[];
  previews: string[];
  error?: string;
  accept?: string;
  multiple?: boolean;
  hint?: string;
  onFiles: (files: File[]) => void;
  onRemove: (index: number) => void;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    if (dropped.length) onFiles(dropped);
  };

  const isImage = (file: File) => file.type.startsWith('image/');

  return (
    <div>
      <label className="block text-sm font-medium text-stone-700 mb-1">{label}</label>
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center gap-1 border-2 border-dashed rounded-lg p-4 cursor-pointer transition text-center ${dragging ? 'border-brand-accent bg-brand-accent/10' : error ? 'border-red-400 bg-red-50' : 'border-brand-accent/50 hover:border-brand-accent hover:bg-brand-accent/5'
          }`}
      >
        {files.length === 0 ? (
          <>
            <svg className="w-8 h-8 text-stone-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1M12 12V4m0 0L8 8m4-4l4 4" />
            </svg>
            <span className="text-xs text-stone-500">Arrastra aquí o <span className="text-brand-accent font-medium">selecciona archivo</span></span>
            {hint && <span className="text-[11px] text-stone-400">{hint}</span>}
          </>
        ) : (
          <div className="w-full space-y-2">
            {files.map((file, i) => (
              <div key={i} className="flex items-center gap-2 border border-stone-200 rounded p-2 bg-white text-left">
                {isImage(file) && previews[i] ? (
                  <img src={previews[i]} alt={file.name} className="w-10 h-10 object-cover rounded border shrink-0" />
                ) : (
                  <FileText className="w-6 h-6 text-brand-accent shrink-0" />
                )}
                <span className="text-xs text-stone-600 truncate flex-1">{file.name}</span>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onRemove(i); }}
                  className="text-red-500 hover:text-red-700 shrink-0 text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            ))}
            <span className="text-[11px] text-brand-accent font-medium block">Agregar otro archivo</span>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const selected = Array.from(e.target.files ?? []);
          if (selected.length) onFiles(selected);
          e.target.value = '';
        }}
      />
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
};

// ========== COMPONENTE KARATE PREVIO ==========
const KaratePrevioFields = ({ name, practico, kyu, error, onPractico, onKyu }: {
  name: string;
  practico: 'no' | 'si' | '';
  kyu: string;
  error?: string;
  onPractico: (value: 'no' | 'si') => void;
  onKyu: (value: string) => void;
}) => (
  <div className="bg-stone-50 border border-brand-accent/30 rounded-lg p-4 space-y-3">
    <label className="block text-sm font-medium text-stone-500 mb-1">
      ¿La persona a inscribir, practica o ha practicado karate?
    </label>
    <div className="flex flex-wrap gap-4">
      <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
        <input type="radio" name={name} checked={practico === 'si'} onChange={() => onPractico('si')} className="size-4 accent-brand-accent" />
        Sí
      </label>
      <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
        <input type="radio" name={name} checked={practico === 'no'} onChange={() => onPractico('no')} className="size-4 accent-brand-accent" />
        No
      </label>
    </div>
    {practico === 'si' && (
      <div>
        <label className="block text-sm font-medium text-stone-500 mb-1">Grado alcanzado (Kyu / Dan) <span className="text-red-500">*</span></label>
        <div className="relative">
          <select
            value={kyu}
            onChange={(e) => onKyu(e.target.value)}
            className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${error ? 'border-red-500' : 'border-brand-accent/60'}`}
          >
            <option value="">Selecciona...</option>
            {KYU_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
      </div>
    )}
  </div>
);

// ========== COMPONENTE WELCOME ==========
const WelcomeScreen = ({ onStart, onNavigateToHome }: { onStart: () => void; onNavigateToHome: () => void }) => (
  <div className="min-h-screen relative bg-fixed flex items-center justify-center px-4" style={{ backgroundImage: `url(${heroImageDesktop})`, backgroundSize: 'fixed', backgroundPosition: 'center' }}>
    <div className="absolute inset-x-0 top-0 -bottom-[2px] z-0 pointer-events-none bg-gradient-to-br from-stone-900/95 via-blue-950/50 to-blue-900 bg-opacity-80 backdrop-blur-md to-transparent" />
    <div className="max-w-7xl w-full text-center relative z-10 pt-8">
      {/* Logo y título */}
      <div className="relative mb-8">
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-64 h-64 rounded-full border-4 border-brand-accent/60 animate-pulse"></div>
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-48 h-48 rounded-full border-2 border-brand-accent/50"></div>
        </div>
        <div className="relative z-10 flex flex-col items-center pt-12 pb-12">
          <div className="w-40 h-40 flex items-center justify-center hover:scale-105 transition-transform duration-300">
            <img src={LogoCuadradoBlanco} alt="Logo Tosei Gusoku" className="w-full h-full object-contain" />
          </div>
        </div>
      </div>
      <div className="space-y-4">
        <h1 className="text-4xl md:text-5xl font-bold text-white mb-2">Sección de Inscripción</h1>
        <h2 className="text-2xl md:text-3xl font-semibold text-brand-accent">Bienvenido(a)</h2>
        <div className="w-24 h-1 bg-brand-accent mx-auto"></div>
      </div>
      {/* Beneficios */}
      <section className="max-w-7xl mx-auto px-8 md:px-[50px] space-y-6 md:space-y-12">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 bg-brand-accent/10 border border-brand-accent/20 px-3 py-1 rounded-full text-brand-accent text-xs font-bold font-display uppercase tracking-wider">
            <Award className="w-3.5 h-3.5" /> Estilo de Vida Marcial
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold font-display tracking-tight text-white">Visualiza tu futuro</h2>
          <p className="text-sm text-center sm:text-base text-gray-300">Por qué entrenar en Escuela Tosei Gusoku va mucho más allá de aprender a golpear o patear.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {MOCK_BENEFITS.map((benefit) => (
            <div key={benefit.id} className="p-6 bg-black/40 rounded-2xl flex flex-col space-y-4 glass-card-hover border border-white/5 relative overflow-hidden group shadow-md shadow-black/40 tracking-tight md:leading-5" style={{ animation: "border-color-change 8s infinite linear" }}>
              <div className={`w-14 h-14 rounded-xl flex items-center justify-center border ${benefit.colorClass}`}>
                {getBenefitIcon(benefit.iconName)}
              </div>
              <div className="space-y-2">
                <h3 className="font-bold text-xl font-display text-white group-hover:text-brand-accent transition-colors">{benefit.title}</h3>
                <p className="text-sm text-gray-300 leading-relaxed font-sans">{benefit.description}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="bg-black/40 border border-amber-700/50 rounded-xl p-6 mb-8 text-left" style={{ animation: "border-color-change 8s infinite linear" }}>
          <h4 className="text-amber-400 font-semibold mb-3 flex items-center">
            <span className="text-xl mr-2">📋</span> Antes de comenzar, ten en cuenta:
          </h4>
          <ul className="space-y-2 text-stone-300 text-sm">
            <li className="flex items-start"><span className="text-amber-400 mr-2">•</span>El formulario consta de 4 secciones y toma aproximadamente 10-15 minutos completarlo</li>
            <li className="flex items-start"><span className="text-amber-400 mr-2">•</span>Necesitarás tener a mano los datos personales del alumno y contacto de padres/tutores</li>
            <li className="flex items-start"><span className="text-amber-400 mr-2">•</span>Deberás cargar, en formato JPG, PNG o PDF y en campos separados: la foto del alumno con fondo blanco, y sus documentos de identidad. Adultos: cédula y pasaporte (obligatorios). Menores: partida de nacimiento (obligatoria) y pasaporte (opcional).</li>
            <li className="flex items-start"><span className="text-amber-400 mr-2">•</span>Al finalizar, deberás aceptar las políticas y reglamentos del Dojo</li>
            <li className="flex items-start"><span className="text-amber-400 mr-2">•</span>Los campos marcados con <span className="text-red-400 mx-1">*</span> son obligatorios</li>
          </ul>
        </div>
      </section>
      <div className="flex w-full items-center justify-between gap-4 py-6 md:px-[50px] md:pb-20">
        <button onClick={onNavigateToHome} className="text-xs text-white hover:text-stone-300 transition underline"> Regresar </button>
        <button onClick={onStart} className="hero-button glass-card-hover cursor-pointer">
          <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
          </svg>
          Comenzar Inscripción
        </button>
      </div>
    </div>
  </div>
);

// ========== BLOQUE DE DOCUMENTO LEGAL ==========
// Renderiza un documento con scroll propio. La casilla de aceptación permanece
// deshabilitada hasta que el usuario llega al final del documento (gate de scroll).
const LegalDocumentBlock = ({
  indexLabel,
  read,
  error,
  scrollRef,
  onScroll,
  name,
  checked,
  label,
  onChange,
  children,
}: {
  indexLabel: string;
  read: boolean;
  error?: string;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onScroll: (e: React.UIEvent<HTMLDivElement>) => void;
  name: string;
  checked: boolean;
  label: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  children: React.ReactNode;
}) => (
  <section className={`overflow-hidden rounded-xl border transition-colors ${checked ? 'border-green-300' : error ? 'border-red-300' : 'border-stone-200'}`}>
    <div className="flex items-center justify-between gap-3 border-b border-stone-200 bg-stone-50 px-4 py-2">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">{indexLabel}</span>
      <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${read ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
        {read ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5 animate-bounce" />}
        {read ? 'Leído' : 'Pendiente'}
      </span>
    </div>
    <div ref={scrollRef} onScroll={onScroll} className="legal-scroll max-h-[55vh] overflow-y-auto bg-white">
      {children}
    </div>
    <div className={`space-y-1 border-t border-stone-200 p-4 ${error ? 'bg-red-50' : 'bg-stone-50'}`}>
      <label className={`flex items-start gap-3 ${read ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`}>
        <input
          type="checkbox"
          name={name}
          checked={checked}
          disabled={!read}
          onChange={onChange}
          className="mt-0.5 h-5 w-5 shrink-0 rounded border-stone-300 text-red-600 focus:ring-red-500 disabled:cursor-not-allowed"
        />
        <span className="text-sm font-medium text-stone-600">{label}</span>
      </label>
      {!read && (
        <p className="pl-8 text-[11px] text-stone-400">Desplázate hasta el final del documento para habilitar esta aceptación.</p>
      )}
      {error && <p className="pl-8 text-xs text-red-500">{error}</p>}
    </div>
  </section>
);

// ========== COMPONENTE PRINCIPAL ==========
const ToseiGusokuForm = () => {
  const router = useRouter();
  const meta = useMetaPixel();
  const [showForm, setShowForm] = useState(false);
  const [step, setStep] = useState(1);
  const [isSuccess, setIsSuccess] = useState(false);
  const formRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (showForm) {
      setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        titleRef.current?.focus();
      }, 50);
    }
  }, [showForm, step]);

  // ===== ESTADO INICIAL =====
  const createInitialFormData = (): FormData => ({
    tipoRegistro: 'ninguno',
    relacionTutor: 'Padre',
    nombreAdulto: '',
    fechaNacimientoAdulto: '',
    sexoAdulto: '',
    tipoSangreAdulto: '',
    alturaAdulto: '',
    tallaPantalonAdulto: '',
    tallaCamisetaAdulto: '',
    direccionAdulto: '',
    cedula: '',
    practicoKarateAdulto: '',
    kyuAdulto: '',
    fotoAdulto: null,
    fotoAdultoPreview: '',
    cedulaAdulto: null,
    pasaporteAdulto: null,
    cedulaAdultoPreview: '',
    pasaporteAdultoPreview: '',
    telefonoContacto: '',
    email: '',
    hijos: [{ id: generarId(), nombre: '', fechaNacimiento: '', sexo: '', tipoSangre: '', altura: '', tallaPantalon: '', tallaCamiseta: '', practicoKarate: '', kyu: '', email: '', foto: null, fotoPreview: '', partidaNacimiento: null, partidaPreview: '', pasaporte: null, pasaportePreview: '', horasSueno: '', tiempoPantallas: '', practicaOtrosDeportes: '', otrosDeportesDetalle: '', apoyoPsicologico: '', apoyoPsicologicoDetalle: '', condicionMedica: '', responsabilidadesCasa: [] }],
    nombreMadre: '',
    telefonoMadre: '',
    nombrePadre: '',
    telefonoPadre: '',
    direccionPadres: '',
    motivoInscripcion: '',
    expectativas6Meses: '',
    interesNino: '',
    horasPractica: '',
    espacioCasa: '',
    compromisoDiario: '',
    asistenciaPadre: '',
    metodoMotivacion: [],
    otroMetodoMotivacion: '',
    razonesKarate: [],
    otraRazon: '',
    compromisoObstaculos: '',
    otroCompromiso: '',
    estadoCivilHogar: [],
    personasACargo: '',
    personasACargoDetalle: '',
    practicaDeporte: '',
    practicaDeporteDetalle: '',
    condicionMedicaAdulto: '',
    medicamentos: '',
    medicamentosDetalle: '',
    apoyoPsicologicoAdulto: '',
    apoyoPsicologicoAdultoDetalle: '',
    horasSuenoAdulto: '',
    tiempoPantallasAdulto: '',
    nivelEstres: '',
    manejoFrustracion: '',
    reaccionCritica: '',
    motivoPractica: '',
    expectativasAdulto6Meses: '',
    porQueAhora: '',
    influenciaInscripcion: [],
    siNoVeResultados: '',
    imagenKarate: '',
    disposicionEtiqueta: '',
    objetivoPrincipal: [],
    queEsperaInstructor: '',
    otrasArtesMarciales: '',
    otrasArtesMarcialesDetalle: '',
    tiempoPracticaArteMarcial: '',
    cuandoPracticoArteMarcial: '',
    aceptoPago: false,
    aceptoMultas: false,
    aceptoPagosParciales: false,
    aceptoPagoIninterrumpido: false,
    aceptoDerechoAdmision: false,
    aceptoPoliticas: false,
    aceptoTerminos: false,
    aceptoPrivacidad: false,
  });

  const [formData, setFormData] = useState<FormData>(createInitialFormData);
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [termsRead, setTermsRead] = useState(false);
  const [privacyRead, setPrivacyRead] = useState(false);
  const termsScrollRef = useRef<HTMLDivElement>(null);
  const privacyScrollRef = useRef<HTMLDivElement>(null);
  const schoolPoliciesRef = useRef<HTMLDivElement>(null);
  const termsBlockRef = useRef<HTMLDivElement>(null);
  const privacyBlockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isSuccess) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isSuccess]);

  // ===== MANEJADORES =====
  // Campos con aviso inmediato junto al input. Devuelve null para los campos sin
  // validación en vivo (esos conservan el comportamiento anterior).
  const validarCampoEnVivo = (name: string, value: string): string | null => {
    switch (name) {
      case 'email': return mensajeEmail(value);
      case 'telefonoContacto':
      case 'telefonoMadre':
      case 'telefonoPadre': return mensajeTelefono(value);
      case 'alturaAdulto': return mensajeAltura(value);
      case 'cedula': return mensajeCedula(value);
      case 'fechaNacimientoAdulto': return mensajeFechaNacimiento(value);
      default: return null;
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    const nextValue: string | boolean = type === 'checkbox' ? checked : value;
    setFormData(prev => ({
      ...prev,
      [name]: nextValue,
    }));

    const liveMessage = validarCampoEnVivo(name, String(nextValue));
    if (liveMessage === null) {
      // Campo sin validación en vivo: al editarlo se limpia su error previo.
      if (errors[name as keyof FormData]) {
        setErrors(prev => ({ ...prev, [name]: '' }));
      }
      return;
    }
    // Se revalida mientras se escribe solo si el campo ya estaba marcado; así no
    // se avisa a medio escribir.
    if (errors[name as keyof FormData] || touched[name]) {
      setErrors(prev => ({ ...prev, [name]: liveMessage }));
    }
  };

  // Al salir del campo se valida y se avisa en el propio input.
  const handleBlur = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    const liveMessage = validarCampoEnVivo(name, value);
    if (liveMessage === null) return;
    setTouched(prev => (prev[name] ? prev : { ...prev, [name]: true }));
    setErrors(prev => ({ ...prev, [name]: liveMessage }));
  };

  // Escribe el error de un campo de un hijo concreto (fecha, altura, etc.).
  const setHijoError = (id: string, field: string, message: string) => {
    const index = formData.hijos.findIndex(h => h.id === id);
    if (index < 0) return;
    setErrors(prev => {
      const hijos = prev.hijos ? [...prev.hijos] : [];
      hijos[index] = { ...(hijos[index] ?? {}), [field]: message };
      return { ...prev, hijos };
    });
  };

  const handleTipoRegistro = (tipo: 'adulto' | 'menor' | 'familiar') => {
    setFormData(prev => ({
      ...prev,
      tipoRegistro: tipo,
      // Resetear campos no usados para evitar datos residuales
      ...(tipo === 'adulto' ? {
        hijos: [],
        nombreMadre: '',
        telefonoMadre: '',
        nombrePadre: '',
        telefonoPadre: '',
      } : tipo === 'familiar' ? {
        // En "familiar" el tutor es uno de los padres: se limpia el bloque de
        // contacto por separado, se conservan los datos del tutor y los hijos.
        nombreMadre: '',
        telefonoMadre: '',
        nombrePadre: '',
        telefonoPadre: '',
      } : {
        nombreAdulto: '',
        fechaNacimientoAdulto: '',
        sexoAdulto: '',
        tipoSangreAdulto: '',
        alturaAdulto: '',
        tallaPantalonAdulto: '',
        tallaCamisetaAdulto: '',
        direccionAdulto: '',
        cedula: '',
        practicoKarateAdulto: '',
        kyuAdulto: '',
        fotoAdulto: null,
        fotoAdultoPreview: '',
        cedulaAdulto: null,
        pasaporteAdulto: null,
        cedulaAdultoPreview: '',
        pasaporteAdultoPreview: '',
        telefonoContacto: '',
      })
    }));
    setErrors({});
  };

  // Manejo de hijos
  const agregarHijo = () => {
    setFormData(prev => ({
      ...prev,
      hijos: [...prev.hijos, { id: generarId(), nombre: '', fechaNacimiento: '', sexo: '', tipoSangre: '', altura: '', tallaPantalon: '', tallaCamiseta: '', practicoKarate: '', kyu: '', email: '', foto: null, fotoPreview: '', partidaNacimiento: null, partidaPreview: '', pasaporte: null, pasaportePreview: '', horasSueno: '', tiempoPantallas: '', practicaOtrosDeportes: '', otrosDeportesDetalle: '', apoyoPsicologico: '', apoyoPsicologicoDetalle: '', condicionMedica: '', responsabilidadesCasa: [] }]
    }));
  };

  const eliminarHijo = (id: string) => {
    if (formData.hijos.length <= 1) return;
    const index = formData.hijos.findIndex(h => h.id === id);
    setFormData(prev => ({
      ...prev,
      hijos: prev.hijos.filter(h => h.id !== id)
    }));
    if (index >= 0) {
      setErrors(prev => {
        const hijos = prev.hijos ? [...prev.hijos] : [];
        hijos.splice(index, 1);
        return { ...prev, hijos };
      });
    }
  };

  const handleHijoChange = (id: string, field: keyof Hijo, value: Hijo[keyof Hijo]) => {
    setFormData(prev => ({
      ...prev,
      hijos: prev.hijos.map(h => h.id === id ? { ...h, [field]: value } : h)
    }));
  };

  const handleHijoFoto = async (id: string, file: File | null) => {
    if (!file) return;
    const processed = await comprimirImagen(file);
    const index = formData.hijos.findIndex(h => h.id === id);
    if (index >= 0) {
      const msg = await validarArchivo(processed, false);
      if (msg) {
        setErrors(prev => {
          const hijos = prev.hijos ? [...prev.hijos] : [];
          hijos[index] = { ...(hijos[index] ?? {}), foto: msg };
          return { ...prev, hijos };
        });
        return;
      }
      setErrors(prev => {
        const hijos = prev.hijos ? [...prev.hijos] : [];
        hijos[index] = { ...(hijos[index] ?? {}), foto: '' };
        return { ...prev, hijos };
      });
    }
    const preview = URL.createObjectURL(processed);
    setFormData(prev => ({
      ...prev,
      hijos: prev.hijos.map(h =>
        h.id === id ? { ...h, foto: processed, fotoPreview: preview } : h
      )
    }));
  };

  const handleHijoFotoRemove = (id: string) => {
    setFormData(prev => ({
      ...prev,
      hijos: prev.hijos.map(h => h.id === id ? { ...h, foto: null, fotoPreview: '' } : h)
    }));
    const index = formData.hijos.findIndex(h => h.id === id);
    if (index >= 0) {
      setErrors(prev => {
        const hijos = prev.hijos ? [...prev.hijos] : [];
        hijos[index] = { ...(hijos[index] ?? {}), foto: '' };
        return { ...prev, hijos };
      });
    }
  };

  const handleHijoDocumento = async (id: string, field: 'partidaNacimiento' | 'pasaporte', file: File | null) => {
    if (!file) return;
    const processed = await comprimirImagen(file);
    const index = formData.hijos.findIndex(h => h.id === id);
    const msg = await validarArchivo(processed, true);
    if (msg) {
      if (index >= 0) {
        setErrors(prev => {
          const hijos = prev.hijos ? [...prev.hijos] : [];
          hijos[index] = { ...(hijos[index] ?? {}), [field]: msg };
          return { ...prev, hijos };
        });
      }
      return;
    }
    if (index >= 0) {
      setErrors(prev => {
        const hijos = prev.hijos ? [...prev.hijos] : [];
        hijos[index] = { ...(hijos[index] ?? {}), [field]: '' };
        return { ...prev, hijos };
      });
    }
    const preview = processed.type.startsWith('image/') ? URL.createObjectURL(processed) : '';
    setFormData(prev => ({
      ...prev,
      hijos: prev.hijos.map(h => {
        if (h.id !== id) return h;
        return field === 'partidaNacimiento'
          ? { ...h, partidaNacimiento: processed, partidaPreview: preview }
          : { ...h, pasaporte: processed, pasaportePreview: preview };
      })
    }));
  };

  const handleHijoDocumentoRemove = (id: string, field: 'partidaNacimiento' | 'pasaporte') => {
    setFormData(prev => ({
      ...prev,
      hijos: prev.hijos.map(h => {
        if (h.id !== id) return h;
        const preview = field === 'partidaNacimiento' ? h.partidaPreview : h.pasaportePreview;
        if (preview) URL.revokeObjectURL(preview);
        return field === 'partidaNacimiento'
          ? { ...h, partidaNacimiento: null, partidaPreview: '' }
          : { ...h, pasaporte: null, pasaportePreview: '' };
      })
    }));
    const hijoIndex = formData.hijos.findIndex(h => h.id === id);
    if (hijoIndex >= 0) {
      setErrors(prev => {
        const hijos = prev.hijos ? [...prev.hijos] : [];
        hijos[hijoIndex] = { ...(hijos[hijoIndex] ?? {}), [field]: '' };
        return { ...prev, hijos };
      });
    }
  };

  // Archivos para adulto
  const handleAdultoFoto = async (file: File | null) => {
    if (!file) return;
    const processed = await comprimirImagen(file);
    const msg = await validarArchivo(processed, false);
    if (msg) {
      setErrors(prev => ({ ...prev, fotoAdulto: msg }));
      return;
    }
    setErrors(prev => ({ ...prev, fotoAdulto: '' }));
    const preview = URL.createObjectURL(processed);
    setFormData(prev => ({
      ...prev,
      fotoAdulto: processed,
      fotoAdultoPreview: preview,
    }));
  };

  const handleAdultoFotoRemove = () => {
    setErrors(prev => ({ ...prev, fotoAdulto: '' }));
    setFormData(prev => ({ ...prev, fotoAdulto: null, fotoAdultoPreview: '' }));
  };

  const handleAdultoDocumento = async (field: 'cedulaAdulto' | 'pasaporteAdulto', file: File | null) => {
    if (!file) return;
    const processed = await comprimirImagen(file);
    const msg = await validarArchivo(processed, true);
    if (msg) {
      setErrors(prev => ({ ...prev, [field]: msg }));
      return;
    }
    setErrors(prev => ({ ...prev, [field]: '' }));
    const preview = processed.type.startsWith('image/') ? URL.createObjectURL(processed) : '';
    setFormData(prev => field === 'cedulaAdulto'
      ? { ...prev, cedulaAdulto: processed, cedulaAdultoPreview: preview }
      : { ...prev, pasaporteAdulto: processed, pasaporteAdultoPreview: preview });
  };

  const handleAdultoDocumentoRemove = (field: 'cedulaAdulto' | 'pasaporteAdulto') => {
    setFormData(prev => {
      const preview = field === 'cedulaAdulto' ? prev.cedulaAdultoPreview : prev.pasaporteAdultoPreview;
      if (preview) URL.revokeObjectURL(preview);
      return field === 'cedulaAdulto'
        ? { ...prev, cedulaAdulto: null, cedulaAdultoPreview: '' }
        : { ...prev, pasaporteAdulto: null, pasaporteAdultoPreview: '' };
    });
    setErrors(prev => ({ ...prev, [field]: '' }));
  };

  const handleMultiSelect = (name: 'metodoMotivacion' | 'razonesKarate' | 'estadoCivilHogar' | 'influenciaInscripcion' | 'objetivoPrincipal', value: string) => {
    setFormData(prev => {
      const current = prev[name];
      if (current.includes(value)) {
        return { ...prev, [name]: current.filter(item => item !== value) };
      } else {
        return { ...prev, [name]: [...current, value] };
      }
    });
  };

  const handleHijoResponsabilidad = (id: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      hijos: prev.hijos.map(h => {
        if (h.id !== id) return h;
        const current = h.responsabilidadesCasa;
        return {
          ...h,
          responsabilidadesCasa: current.includes(value)
            ? current.filter(item => item !== value)
            : [...current, value],
        };
      })
    }));
    const index = formData.hijos.findIndex(h => h.id === id);
    if (index >= 0) {
      setErrors(prev => {
        const hijos = prev.hijos ? [...prev.hijos] : [];
        hijos[index] = { ...(hijos[index] ?? {}), responsabilidadesCasa: '' };
        return { ...prev, hijos };
      });
    }
  };

  // ===== VALIDACIONES =====
  const validarAdulto = (newErrors: FormErrors) => {
    if (!formData.nombreAdulto.trim()) newErrors.nombreAdulto = 'Campo requerido';
    const fechaMsg = mensajeFechaNacimiento(formData.fechaNacimientoAdulto);
    if (fechaMsg) newErrors.fechaNacimientoAdulto = fechaMsg;
    if (!formData.sexoAdulto) newErrors.sexoAdulto = 'Selecciona una opción';
    if (!formData.tipoSangreAdulto) newErrors.tipoSangreAdulto = 'Selecciona una opción';
    if (!formData.direccionAdulto.trim()) newErrors.direccionAdulto = 'Campo requerido';
    if (formData.tallaPantalonAdulto && !TALLAS_ROPA.includes(formData.tallaPantalonAdulto)) newErrors.tallaPantalonAdulto = 'Selecciona una talla válida';
    else if (!formData.tallaPantalonAdulto) newErrors.tallaPantalonAdulto = 'Selecciona una talla';
    if (formData.tallaCamisetaAdulto && !TALLAS_ROPA.includes(formData.tallaCamisetaAdulto)) newErrors.tallaCamisetaAdulto = 'Selecciona una talla válida';
    else if (!formData.tallaCamisetaAdulto) newErrors.tallaCamisetaAdulto = 'Selecciona una talla';
    if (!formData.cedula.trim()) newErrors.cedula = 'Campo requerido';
    else if (!esCedulaValida(formData.cedula)) newErrors.cedula = 'La cédula debe tener exactamente 11 dígitos (ej: 00123456789)';
    const alturaMsg = mensajeAltura(formData.alturaAdulto);
    if (alturaMsg) newErrors.alturaAdulto = alturaMsg;
    if (!formData.fotoAdulto) newErrors.fotoAdulto = 'Foto requerida';
    else {
      const msg = validarArchivoBasico(formData.fotoAdulto, false);
      if (msg) newErrors.fotoAdulto = msg;
    }
    if (!formData.cedulaAdulto) newErrors.cedulaAdulto = 'Cédula requerida';
    else {
      const msg = validarArchivoBasico(formData.cedulaAdulto, true);
      if (msg) newErrors.cedulaAdulto = msg;
    }
    if (!formData.pasaporteAdulto) newErrors.pasaporteAdulto = 'Pasaporte requerido';
    else {
      const msg = validarArchivoBasico(formData.pasaporteAdulto, true);
      if (msg) newErrors.pasaporteAdulto = msg;
    }
    const emailMsg = mensajeEmail(formData.email);
    if (emailMsg) newErrors.email = emailMsg;
    const telContactoMsg = mensajeTelefono(formData.telefonoContacto);
    if (telContactoMsg) newErrors.telefonoContacto = telContactoMsg;
    if (formData.practicoKarateAdulto === 'si' && !formData.kyuAdulto) newErrors.kyuAdulto = 'Selecciona el grado alcanzado';
  };

  const validarHijos = (newErrors: FormErrors) => {
    const hijosErrores: { [key: string]: string }[] = [];
    formData.hijos.forEach((hijo, index) => {
      const err: { [key: string]: string } = {};
      if (!hijo.nombre.trim()) { err.nombre = `Nombre del hijo ${index + 1} requerido`; }
      if (hijo.email.trim() && !esEmailValido(hijo.email)) { err.email = `Correo del hijo ${index + 1} inválido`; }
      if (!hijo.fechaNacimiento) { err.fechaNacimiento = `Fecha de nacimiento del hijo ${index + 1} requerida`; }
      else if (!esFechaNacimientoValida(hijo.fechaNacimiento)) { err.fechaNacimiento = `El hijo ${index + 1} debe tener al menos ${EDAD_MINIMA_ANIOS} años`; }
      if (!hijo.altura.trim()) { err.altura = `Altura del hijo ${index + 1} requerida`; }
      else if (!esAlturaValida(hijo.altura)) { err.altura = `Altura del hijo ${index + 1} inválida (entre 50 y 250 cm)`; }
      if (!hijo.tipoSangre) { err.tipoSangre = `Tipo de sangre del hijo ${index + 1} requerido`; }
      if (!hijo.sexo) { err.sexo = `Sexo del hijo ${index + 1} requerido`; }
      if (hijo.tallaPantalon && !TALLAS_ROPA.includes(hijo.tallaPantalon)) { err.tallaPantalon = `Selecciona una talla válida para el hijo ${index + 1}`; }
      else if (!hijo.tallaPantalon) { err.tallaPantalon = `Selecciona una talla para el hijo ${index + 1}`; }
      if (hijo.tallaCamiseta && !TALLAS_ROPA.includes(hijo.tallaCamiseta)) { err.tallaCamiseta = `Selecciona una talla válida para el hijo ${index + 1}`; }
      else if (!hijo.tallaCamiseta) { err.tallaCamiseta = `Selecciona una talla para el hijo ${index + 1}`; }
      if (!hijo.foto) { err.foto = `Foto del hijo ${index + 1} requerida`; }
      else {
        const msg = validarArchivoBasico(hijo.foto, false);
        if (msg) { err.foto = msg; }
      }
      if (hijo.practicoKarate === 'si' && !hijo.kyu) { err.kyu = `Grado del hijo ${index + 1} requerido`; }
      if (!hijo.partidaNacimiento) { err.partidaNacimiento = `Partida de nacimiento del hijo ${index + 1} requerida`; }
      else {
        const msg = validarArchivoBasico(hijo.partidaNacimiento, true);
        if (msg) { err.partidaNacimiento = msg; }
      }
      // Opcional en menores: solo se valida si lo adjuntan.
      if (hijo.pasaporte) {
        const msg = validarArchivoBasico(hijo.pasaporte, true);
        if (msg) { err.pasaporte = msg; }
      }
      hijosErrores.push(err);
    });
    if (hijosErrores.some((err) => Object.keys(err).length > 0)) newErrors.hijos = hijosErrores;
  };

  const validarContactoPadres = (newErrors: FormErrors) => {
    if (!formData.nombreMadre.trim()) newErrors.nombreMadre = 'Campo requerido';
    const telMadreMsg = mensajeTelefono(formData.telefonoMadre);
    if (telMadreMsg) newErrors.telefonoMadre = telMadreMsg;
    if (!formData.nombrePadre.trim()) newErrors.nombrePadre = 'Campo requerido';
    const telPadreMsg = mensajeTelefono(formData.telefonoPadre);
    if (telPadreMsg) newErrors.telefonoPadre = telPadreMsg;
    if (!formData.direccionPadres.trim()) newErrors.direccionPadres = 'Campo requerido';
    const emailMsg = mensajeEmail(formData.email);
    if (emailMsg) newErrors.email = emailMsg;
  };

  const validateStep1 = () => {
    const newErrors: FormErrors = {};
    const { tipoRegistro } = formData;

    if (tipoRegistro === 'ninguno') {
      newErrors.tipoRegistro = 'Debes seleccionar quién se inscribe';
      setErrors(newErrors);
      return false;
    }

    if (tipoRegistro === 'adulto') {
      validarAdulto(newErrors);
    } else if (tipoRegistro === 'familiar') {
      validarAdulto(newErrors);
      validarHijos(newErrors);
    } else {
      validarHijos(newErrors);
      validarContactoPadres(newErrors);
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStepHabitos = () => {
    const newErrors: FormErrors = {};
    const esAdulto = formData.tipoRegistro === 'adulto';
    const esFamiliar = formData.tipoRegistro === 'familiar';
    const tieneHijos = formData.tipoRegistro === 'menor' || esFamiliar;

    // Bloque adulto (aplica al adulto y también al tutor de una inscripción familiar)
    if (esAdulto || esFamiliar) {
      if (formData.estadoCivilHogar.length === 0) { newErrors.estadoCivilHogar = 'Selecciona al menos una opción'; }
      if (!formData.personasACargo) { newErrors.personasACargo = 'Selecciona una opción'; }
      else if (formData.personasACargo === 'Si' && !formData.personasACargoDetalle.trim()) { newErrors.personasACargoDetalle = 'Especifica quiénes'; }
      if (!formData.otrasArtesMarciales) { newErrors.otrasArtesMarciales = 'Selecciona una opción'; }
      else if (formData.otrasArtesMarciales === 'Si') {
        if (!formData.otrasArtesMarcialesDetalle.trim()) { newErrors.otrasArtesMarcialesDetalle = 'Especifica cuál'; }
        if (!formData.tiempoPracticaArteMarcial) { newErrors.tiempoPracticaArteMarcial = 'Selecciona una opción'; }
        if (!formData.cuandoPracticoArteMarcial) { newErrors.cuandoPracticoArteMarcial = 'Selecciona una opción'; }
      }
      if (!formData.practicaDeporte) { newErrors.practicaDeporte = 'Selecciona una opción'; }
      else if (formData.practicaDeporte === 'Si' && !formData.practicaDeporteDetalle.trim()) { newErrors.practicaDeporteDetalle = 'Especifica cuál'; }
      if (!formData.condicionMedicaAdulto.trim()) { newErrors.condicionMedicaAdulto = 'Escribe "Ninguna" si no aplica'; }
      if (!formData.medicamentos) { newErrors.medicamentos = 'Selecciona una opción'; }
      else if (formData.medicamentos === 'Si' && !formData.medicamentosDetalle.trim()) { newErrors.medicamentosDetalle = 'Especifica cuáles'; }
      if (!formData.apoyoPsicologicoAdulto) { newErrors.apoyoPsicologicoAdulto = 'Selecciona una opción'; }
      if (!formData.horasSuenoAdulto) { newErrors.horasSuenoAdulto = 'Selecciona una opción'; }
      if (!formData.tiempoPantallasAdulto) { newErrors.tiempoPantallasAdulto = 'Selecciona una opción'; }
      if (!formData.nivelEstres) { newErrors.nivelEstres = 'Selecciona una opción'; }
      if (!formData.manejoFrustracion) { newErrors.manejoFrustracion = 'Selecciona una opción'; }
      if (!formData.reaccionCritica) { newErrors.reaccionCritica = 'Selecciona una opción'; }
      if (!formData.motivoPractica.trim()) { newErrors.motivoPractica = 'Campo requerido'; }
      if (!formData.expectativasAdulto6Meses.trim()) { newErrors.expectativasAdulto6Meses = 'Campo requerido'; }
      if (!formData.porQueAhora.trim()) { newErrors.porQueAhora = 'Campo requerido'; }
      if (formData.influenciaInscripcion.length === 0) { newErrors.influenciaInscripcion = 'Selecciona al menos una opción'; }
      if (!formData.siNoVeResultados) { newErrors.siNoVeResultados = 'Selecciona una opción'; }
      if (!formData.imagenKarate.trim()) { newErrors.imagenKarate = 'Campo requerido'; }
      if (!formData.disposicionEtiqueta) { newErrors.disposicionEtiqueta = 'Selecciona una opción'; }
      if (formData.objetivoPrincipal.length === 0) { newErrors.objetivoPrincipal = 'Selecciona al menos una opción'; }
      if (!formData.queEsperaInstructor.trim()) { newErrors.queEsperaInstructor = 'Campo requerido'; }
    }

    // Bloque hijos
    if (tieneHijos) {
      const hijosErrores: Record<string, string>[] = [];
      formData.hijos.forEach((hijo, index) => {
        const err: Record<string, string> = {};
        if (!hijo.horasSueno) { err.horasSueno = `Selecciona una opción para el hijo ${index + 1}`; }
        if (!hijo.tiempoPantallas) { err.tiempoPantallas = `Selecciona una opción para el hijo ${index + 1}`; }
        if (!hijo.practicaOtrosDeportes) { err.practicaOtrosDeportes = `Selecciona una opción para el hijo ${index + 1}`; }
        if (!hijo.apoyoPsicologico) { err.apoyoPsicologico = `Selecciona una opción para el hijo ${index + 1}`; }
        if (!hijo.condicionMedica.trim()) { err.condicionMedica = `Escribe "Ninguna" si no aplica (hijo ${index + 1})`; }
        if (hijo.responsabilidadesCasa.length === 0) { err.responsabilidadesCasa = `Selecciona al menos una (hijo ${index + 1})`; }
        hijosErrores.push(err);
      });
      if (hijosErrores.some((err) => Object.keys(err).length > 0)) newErrors.hijos = hijosErrores;

      if (!formData.motivoInscripcion.trim()) { newErrors.motivoInscripcion = 'Campo requerido'; }
      if (!formData.expectativas6Meses.trim()) { newErrors.expectativas6Meses = 'Campo requerido'; }
      if (!formData.interesNino) { newErrors.interesNino = 'Selecciona una opción'; }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep2 = () => {
    const newErrors: FormErrors = {};
    if (!formData.horasPractica) newErrors.horasPractica = 'Selecciona una opción';
    if (!formData.espacioCasa) newErrors.espacioCasa = 'Selecciona una opción';
    if (!formData.compromisoDiario) newErrors.compromisoDiario = 'Selecciona una opción';
    if (formData.razonesKarate.length === 0) newErrors.razonesKarate = 'Selecciona al menos una opción';
    if (!formData.compromisoObstaculos) newErrors.compromisoObstaculos = 'Selecciona una opción';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep3 = () => {
    const newErrors: FormErrors = {};
    const camposAceptacion = [
      'aceptoPago', 'aceptoMultas', 'aceptoPagosParciales',
      'aceptoPagoIninterrumpido', 'aceptoDerechoAdmision', 'aceptoPoliticas'
    ] as const;
    camposAceptacion.forEach(campo => {
      if (!formData[campo]) newErrors[campo] = 'Debes aceptar para continuar';
    });
    if (!formData.aceptoTerminos) {
      newErrors.aceptoTerminos = termsRead
        ? 'Debes aceptar los Términos y Condiciones para continuar'
        : 'Lee los Términos y Condiciones hasta el final para poder aceptarlos';
    }
    if (!formData.aceptoPrivacidad) {
      newErrors.aceptoPrivacidad = privacyRead
        ? 'Debes aceptar la Política de Privacidad para continuar'
        : 'Lee la Política de Privacidad hasta el final para poder aceptarla';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  type StepKey = 'datos' | 'habitos' | 'compromiso' | 'politicas';

  const activeSteps: { key: StepKey; label: string }[] = formData.tipoRegistro === 'ninguno'
    ? [{ key: 'datos', label: 'Datos Personales' }]
    : [
        { key: 'datos', label: 'Datos Personales' },
        { key: 'habitos', label: 'Hábitos y bienestar' },
        { key: 'compromiso', label: 'Compromiso' },
        { key: 'politicas', label: 'Políticas' },
      ];
  const safeStep = Math.min(step, activeSteps.length);
  const currentStep = activeSteps[safeStep - 1];

  // Marca como leídos los documentos que no requieren scroll (contenido corto)
  // en cuanto el usuario entra al paso de Políticas.
  useEffect(() => {
    if (currentStep?.key !== 'politicas') return;
    const raf = requestAnimationFrame(() => {
      const termsEl = termsScrollRef.current;
      const privacyEl = privacyScrollRef.current;
      if (termsEl && termsEl.scrollHeight <= termsEl.clientHeight + READ_THRESHOLD) setTermsRead(true);
      if (privacyEl && privacyEl.scrollHeight <= privacyEl.clientHeight + READ_THRESHOLD) setPrivacyRead(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [currentStep]);

  const handleDocumentScroll = (setter: React.Dispatch<React.SetStateAction<boolean>>) => (event: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    if (scrollTop + clientHeight >= scrollHeight - READ_THRESHOLD) setter(true);
  };

  const validateStepByKey = (key: StepKey) => {
    switch (key) {
      case 'datos': return validateStep1();
      case 'habitos': return validateStepHabitos();
      case 'compromiso': return validateStep2();
      case 'politicas': return validateStep3();
      default: return false;
    }
  };

  const handleNext = () => {
    if (!currentStep || currentStep.key === 'politicas') return;
    if (validateStepByKey(currentStep.key)) setStep((prev) => Math.min(prev + 1, activeSteps.length));
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const submitEnrollment = async () => {
    const esTutor = formData.tipoRegistro === 'familiar';
    const tutorApplicant = {
      name: formData.nombreAdulto,
      dateOfBirth: formData.fechaNacimientoAdulto,
      profileData: {
        sexo: formData.sexoAdulto,
        bloodType: formData.tipoSangreAdulto,
        height: formData.alturaAdulto,
        pantSize: formData.tallaPantalonAdulto,
        shirtSize: formData.tallaCamisetaAdulto,
        address: formData.direccionAdulto,
        nationalId: formData.cedula,
        medicalInfo: formData.condicionMedicaAdulto,
        haPracticadoKarate: formData.practicoKarateAdulto === 'si',
        kyu: formData.practicoKarateAdulto === 'si' ? formData.kyuAdulto : '',
        // Hábitos y bienestar (adulto / tutor)
        estadoCivilHogar: formData.estadoCivilHogar,
        personasACargo: formData.personasACargo,
        personasACargoDetalle: formData.personasACargoDetalle,
        practicaDeporte: formData.practicaDeporte,
        practicaDeporteDetalle: formData.practicaDeporteDetalle,
        medicamentos: formData.medicamentos,
        medicamentosDetalle: formData.medicamentosDetalle,
        apoyoPsicologico: formData.apoyoPsicologicoAdulto,
        apoyoPsicologicoDetalle: formData.apoyoPsicologicoAdultoDetalle,
        horasSueno: formData.horasSuenoAdulto,
        tiempoPantallas: formData.tiempoPantallasAdulto,
        nivelEstres: formData.nivelEstres,
        manejoFrustracion: formData.manejoFrustracion,
        reaccionCritica: formData.reaccionCritica,
        motivoPractica: formData.motivoPractica,
        expectativas6Meses: formData.expectativasAdulto6Meses,
        porQueAhora: formData.porQueAhora,
        influenciaInscripcion: formData.influenciaInscripcion,
        siNoVeResultados: formData.siNoVeResultados,
        imagenKarate: formData.imagenKarate,
        disposicionEtiqueta: formData.disposicionEtiqueta,
        objetivoPrincipal: formData.objetivoPrincipal,
        queEsperaInstructor: formData.queEsperaInstructor,
        otrasArtesMarciales: formData.otrasArtesMarciales,
        otrasArtesMarcialesDetalle: formData.otrasArtesMarcialesDetalle,
        tiempoPracticaArteMarcial: formData.tiempoPracticaArteMarcial,
        cuandoPracticoArteMarcial: formData.cuandoPracticoArteMarcial,
        ...(esTutor ? { esTutor: true, relacionConHijos: formData.relacionTutor } : {}),
      },
    };
    const hijoApplicants = formData.hijos.map((hijo) => ({
      name: hijo.nombre,
      dateOfBirth: hijo.fechaNacimiento,
      email: hijo.email.trim() || undefined,
      profileData: {
        sexo: hijo.sexo,
        bloodType: hijo.tipoSangre,
        height: hijo.altura,
        pantSize: hijo.tallaPantalon,
        shirtSize: hijo.tallaCamiseta,
        medicalInfo: hijo.condicionMedica,
        haPracticadoKarate: hijo.practicoKarate === 'si',
        kyu: hijo.practicoKarate === 'si' ? hijo.kyu : '',
        horasSueno: hijo.horasSueno,
        tiempoPantallas: hijo.tiempoPantallas,
        practicaOtrosDeportes: hijo.practicaOtrosDeportes,
        otrosDeportesDetalle: hijo.otrosDeportesDetalle,
        apoyoPsicologico: hijo.apoyoPsicologico,
        apoyoPsicologicoDetalle: hijo.apoyoPsicologicoDetalle,
        responsabilidadesCasa: hijo.responsabilidadesCasa,
      },
    }));
    const applicants = formData.tipoRegistro === 'adulto'
      ? [tutorApplicant]
      : formData.tipoRegistro === 'familiar'
        ? [tutorApplicant, ...hijoApplicants]
        : hijoApplicants;
    const contactPhone = formData.tipoRegistro === 'menor' ? formData.telefonoMadre : formData.telefonoContacto;
    const registrationData = { tipoRegistro: formData.tipoRegistro, esTutor, relacionTutor: esTutor ? formData.relacionTutor : '', nombreMadre: formData.nombreMadre, telefonoMadre: formData.telefonoMadre, nombrePadre: formData.nombrePadre, telefonoPadre: formData.telefonoPadre, direccionPadres: formData.direccionPadres, condicionMedica: formData.hijos.map(h => h.condicionMedica).filter(Boolean).join(' · '), motivoInscripcion: formData.motivoInscripcion, expectativas6Meses: formData.expectativas6Meses, interesNino: formData.interesNino, horasPractica: formData.horasPractica, espacioCasa: formData.espacioCasa, compromisoDiario: formData.compromisoDiario, asistenciaPadre: formData.asistenciaPadre, metodoMotivacion: formData.metodoMotivacion, razonesKarate: formData.razonesKarate, compromisoObstaculos: formData.compromisoObstaculos, aceptoPago: formData.aceptoPago, aceptoMultas: formData.aceptoMultas, aceptoPagosParciales: formData.aceptoPagosParciales, aceptoPagoIninterrumpido: formData.aceptoPagoIninterrumpido, aceptoDerechoAdmision: formData.aceptoDerechoAdmision, aceptoPoliticas: formData.aceptoPoliticas, aceptoTerminos: formData.aceptoTerminos, aceptoPrivacidad: formData.aceptoPrivacidad, aceptoTerminosLegales: formData.aceptoTerminos && formData.aceptoPrivacidad, terminosLegalesAceptadosEn: new Date().toISOString() };

    // Cada archivo se sube en su propia petición, indicando a qué aspirante y a
    // qué tipo de documento corresponde. Antes iban todos juntos y, si el total
    // superaba 4.5 MB, Vercel rechazaba la petición con el error 413.
    const uploads: { applicantIndex: number; docType: DocumentKey; file: File }[] = [];
    if (formData.tipoRegistro === 'adulto' || formData.tipoRegistro === 'familiar') {
      if (formData.fotoAdulto) uploads.push({ applicantIndex: 0, docType: 'PROFILE_PHOTO', file: formData.fotoAdulto });
      if (formData.cedulaAdulto) uploads.push({ applicantIndex: 0, docType: 'IDENTITY', file: formData.cedulaAdulto });
      if (formData.pasaporteAdulto) uploads.push({ applicantIndex: 0, docType: 'PASSPORT', file: formData.pasaporteAdulto });
    }
    const hijoOffset = formData.tipoRegistro === 'familiar' ? 1 : 0;
    formData.hijos.forEach((hijo, index) => {
      const applicantIndex = index + hijoOffset;
      if (hijo.foto) uploads.push({ applicantIndex, docType: 'PROFILE_PHOTO', file: hijo.foto });
      if (hijo.partidaNacimiento) uploads.push({ applicantIndex, docType: 'BIRTH_CERTIFICATE', file: hijo.partidaNacimiento });
      if (hijo.pasaporte) uploads.push({ applicantIndex, docType: 'PASSPORT', file: hijo.pasaporte });
    });

    setIsSubmitting(true);
    setSubmitError('');

    const submissionId = crypto.randomUUID();
    const tokens: string[] = [];
    for (const item of uploads) {
      const cuerpo = new FormData();
      cuerpo.append('submissionId', submissionId);
      cuerpo.append('applicantIndex', String(item.applicantIndex));
      cuerpo.append('docType', item.docType);
      cuerpo.append('file', item.file);
      let uploadResponse: Response;
      try {
        uploadResponse = await fetch('/api/enrollments/family/document', { method: 'POST', body: cuerpo });
      } catch (error) {
        setIsSubmitting(false);
        const extra = error instanceof Error && error.message ? ` (${error.message})` : '';
        setSubmitError(`No fue posible subir los documentos: falló la conexión con el servidor${extra}. Verifica tu conexión e inténtalo nuevamente.`);
        return;
      }
      if (!uploadResponse.ok) {
        setIsSubmitting(false);
        setSubmitError(await describirErrorRespuesta(uploadResponse, 'No fue posible subir los documentos'));
        return;
      }
      const uploadResult = await uploadResponse.json().catch(() => null) as { token?: string } | null;
      if (!uploadResult?.token) {
        setIsSubmitting(false);
        setSubmitError('No fue posible subir los documentos. Inténtalo nuevamente.');
        return;
      }
      tokens.push(uploadResult.token);
    }

    let response: Response;
    try {
      response = await fetch('/api/enrollments/family', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: { email: formData.email, phone: contactPhone, applicants, registrationData }, documents: tokens }),
      });
    } catch (error) {
      setIsSubmitting(false);
      const extra = error instanceof Error && error.message ? ` (${error.message})` : '';
      setSubmitError(`No fue posible enviar la inscripción: falló la conexión con el servidor${extra}. Verifica tu conexión e inténtalo nuevamente.`);
      return;
    }
    setIsSubmitting(false);
    if (!response.ok) {
      setSubmitError(await describirErrorRespuesta(response, 'No fue posible enviar la inscripción'));
      return;
    }
    setIsSuccess(true);
    meta.track('Lead', { value: 3000, currency: 'DOP' });
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    for (let i = 0; i < activeSteps.length; i++) {
      if (!validateStepByKey(activeSteps[i].key)) {
        setStep(i + 1);
        if (activeSteps[i].key === 'politicas') {
          // Lleva al usuario al primer bloque pendiente para que sepa qué falta.
          const schoolMissing = [
            'aceptoPago', 'aceptoMultas', 'aceptoPagosParciales',
            'aceptoPagoIninterrumpido', 'aceptoDerechoAdmision', 'aceptoPoliticas',
          ].some((key) => !formData[key as keyof FormData]);
          const target = schoolMissing
            ? schoolPoliciesRef.current
            : (!termsRead || !formData.aceptoTerminos)
              ? termsBlockRef.current
              : privacyBlockRef.current;
          requestAnimationFrame(() => target?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        }
        return;
      }
    }
    setSubmitError('');
    void submitEnrollment();
  };

  const handleStart = () => {
    setShowForm(true);
    setStep(1);
    setErrors({});
    setTouched({});
    setSubmitError('');
    setTermsRead(false);
    setPrivacyRead(false);
    setFormData(createInitialFormData());
  };

  // ===== RENDERIZADO =====
  const renderStep1 = () => {
    const { tipoRegistro } = formData;
    return (
      <div className="space-y-6">
        <h3 className="text-xl font-semibold text-brand-accent border-b pb-3">Datos del Registro</h3>

        {/* Selector de tipo */}
        <div className="bg-stone-100 p-4  border-brand-accent border-1 rounded-lg">
          <label className="block text-base text-brand-accent text-center pb-6 font-medium  mb-2">¿Quién se inscribe? <span className="text-red-500">*</span></label>
          <div className="flex justify-center flex-wrap gap-4">
            <button
              type="button"
              onClick={() => handleTipoRegistro('menor')}
              className={`px-6 py-2 rounded-full border-1 transition  font-medium ${tipoRegistro === 'menor' ? 'border-brand-accent bg-brand-accent/5 text-brand-accent' : 'border-stone-300 text-stone-500 hover:border-stone-400'}`}
            >
              Menor de edad (tutor)
            </button>
            <button
              type="button"
              onClick={() => handleTipoRegistro('adulto')}
              className={`px-6 py-2 rounded-full border-1 transition font-medium ${tipoRegistro === 'adulto' ? 'border-brand-accent bg-brand-accent/10 text-brand-accent' : 'border-stone-300 text-stone-500 hover:border-stone-400'}`}
            >
              Adulto (mayor de edad)
            </button>
            <button
              type="button"
              onClick={() => handleTipoRegistro('familiar')}
              className={`px-6 py-2 rounded-full border-1 transition font-medium ${tipoRegistro === 'familiar' ? 'border-brand-accent bg-brand-accent/10 text-brand-accent' : 'border-stone-300 text-stone-500 hover:border-stone-400'}`}
            >
              Familia (tutor + hijos)
            </button>
          </div>
          {errors.tipoRegistro && <p className="text-red-500 text-sm text-center mt-2">{errors.tipoRegistro}</p>}
        </div>

        {tipoRegistro === 'ninguno' ? (
          <p className="text-center text-stone-400 text-sm pt-2">Selecciona una opción para completar tus datos.</p>
        ) : tipoRegistro === 'adulto' || tipoRegistro === 'familiar' ? (
          // ===== ADULTO / FAMILIAR =====
          <div className="space-y-6">
            {tipoRegistro === 'familiar' && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                <h4 className="font-semibold text-emerald-800">Tutor que también se inscribe</h4>
                <p className="text-sm text-emerald-700">El padre/madre o tutor se inscribe como alumno y, al completar su registro, podrá dar seguimiento a la cuenta de sus hijos desde su propio portal.</p>
              </div>
            )}
            <div className="space-y-4">
              {tipoRegistro === 'familiar' && (
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Relación del tutor con los hijos <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <select name="relacionTutor" value={formData.relacionTutor} onChange={handleChange}
                      className="w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none border-brand-accent/60">
                      <option value="Padre">Padre</option>
                      <option value="Madre">Madre</option>
                      <option value="Tutor legal">Tutor legal</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}
            <div>
              <label className="block text-sm font-medium text-stone-500 mb-1">Nombre y Apellido <span className="text-red-500">*</span></label>
              <input type="text" name="nombreAdulto" value={formData.nombreAdulto} onChange={handleChange}
                className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.nombreAdulto ? 'border-red-500' : 'border-brand-accent/60'}`} />
              {errors.nombreAdulto && <p className="text-red-500 text-xs mt-1">{errors.nombreAdulto}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-500 mb-1">Fecha de Nacimiento <span className="text-red-500">*</span></label>
              <DatePicker
                variant="light"
                captionLayout="dropdown"
                id="fechaNacimientoAdulto"
                value={formData.fechaNacimientoAdulto}
                max={fechaMaximaNacimiento()}
                className={errors.fechaNacimientoAdulto ? 'border-red-500' : undefined}
                onChange={(value) => {
                  setFormData(prev => ({ ...prev, fechaNacimientoAdulto: value }));
                  setErrors(prev => ({ ...prev, fechaNacimientoAdulto: mensajeFechaNacimiento(value) }));
                }}
              />
              {errors.fechaNacimientoAdulto && <p className="text-red-500 text-xs mt-1">{errors.fechaNacimientoAdulto}</p>}
              <p className="text-xs text-stone-400 mt-1">No se admiten menores de {EDAD_MINIMA_ANIOS} años.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-500 mb-1">Sexo <span className="text-red-500">*</span></label>
              <div className="relative">
                <select name="sexoAdulto" value={formData.sexoAdulto} onChange={handleChange}
                  className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.sexoAdulto ? 'border-red-500' : 'border-brand-accent/60'}`}>
                  <option value="">Selecciona...</option>
                  <option value="Masculino">Masculino</option>
                  <option value="Femenino">Femenino</option>
                </select>
                <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {errors.sexoAdulto && <p className="text-red-500 text-xs mt-1">{errors.sexoAdulto}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-500 mb-1">Número de Cédula <span className="text-red-500">*</span></label>
              <input type="text" inputMode="numeric" maxLength={11} name="cedula" value={formData.cedula}
                onChange={(e) => {
                  const value = soloDigitos(e.target.value).slice(0, 11);
                  setFormData(prev => ({ ...prev, cedula: value }));
                  if (errors.cedula) setErrors(prev => ({ ...prev, cedula: mensajeCedula(value) }));
                }}
                onBlur={(e) => setErrors(prev => ({ ...prev, cedula: mensajeCedula(soloDigitos(e.target.value).slice(0, 11)) }))}
                className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.cedula ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="Ej: 00123456789" />
              {errors.cedula && <p className="text-red-500 text-xs mt-1">{errors.cedula}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-500 mb-1">Email <span className="text-red-500">*</span></label>
              <input type="email" name="email" value={formData.email} onChange={handleChange} onBlur={handleBlur}
                className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.email ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="correo@ejemplo.com" />
              {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-500 mb-1">Teléfono de Contacto <span className="text-red-500">*</span></label>
              <input type="tel" inputMode="tel" maxLength={20} name="telefonoContacto" value={formData.telefonoContacto} onChange={handleChange} onBlur={handleBlur}
                className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.telefonoContacto ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="0412-1234567" />
              {errors.telefonoContacto && <p className="text-red-500 text-xs mt-1">{errors.telefonoContacto}</p>}
            </div>
            <KaratePrevioFields
              name="practico-karate-adulto"
              practico={formData.practicoKarateAdulto}
              kyu={formData.kyuAdulto}
              error={errors.kyuAdulto}
              onPractico={(value) => {
                setFormData(prev => ({ ...prev, practicoKarateAdulto: value, kyuAdulto: value === 'si' ? prev.kyuAdulto : '' }));
                if (errors.kyuAdulto) setErrors(prev => ({ ...prev, kyuAdulto: '' }));
              }}
              onKyu={(value) => setFormData(prev => ({ ...prev, kyuAdulto: value }))}
            />
            <div>
              <label className="block text-sm font-medium text-stone-500 mb-1">Tipo de Sangre <span className="text-red-500">*</span></label>
              <div className="relative">
                <select name="tipoSangreAdulto" value={formData.tipoSangreAdulto} onChange={handleChange}
                  className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.tipoSangreAdulto ? 'border-red-500' : 'border-brand-accent/60'}`}>
                  <option value="">Selecciona...</option>
                  {TIPOS_SANGRE.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {errors.tipoSangreAdulto && <p className="text-red-500 text-xs mt-1">{errors.tipoSangreAdulto}</p>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">Altura (cm) <span className="text-red-500">*</span></label>
                <input type="number" min="50" max="250" name="alturaAdulto" value={formData.alturaAdulto} onChange={handleChange} onBlur={handleBlur}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.alturaAdulto ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="Ej: 170" />
                {errors.alturaAdulto && <p className="text-red-500 text-xs mt-1">{errors.alturaAdulto}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">Talla de Pantalón <span className="text-red-500">*</span></label>
                <div className="relative">
                  <select name="tallaPantalonAdulto" value={formData.tallaPantalonAdulto} onChange={handleChange}
                    className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.tallaPantalonAdulto ? 'border-red-500' : 'border-brand-accent/60'}`}>
                    <option value="">Selecciona...</option>
                    {TALLAS_ROPA.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {errors.tallaPantalonAdulto && <p className="text-red-500 text-xs mt-1">{errors.tallaPantalonAdulto}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">Talla de T-shirt <span className="text-red-500">*</span></label>
                <div className="relative">
                  <select name="tallaCamisetaAdulto" value={formData.tallaCamisetaAdulto} onChange={handleChange}
                    className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.tallaCamisetaAdulto ? 'border-red-500' : 'border-brand-accent/60'}`}>
                    <option value="">Selecciona...</option>
                    {TALLAS_ROPA.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {errors.tallaCamisetaAdulto && <p className="text-red-500 text-xs mt-1">{errors.tallaCamisetaAdulto}</p>}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-500 mb-1">Dirección <span className="text-red-500">*</span></label>
              <input type="text" name="direccionAdulto" value={formData.direccionAdulto} onChange={handleChange}
                className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.direccionAdulto ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="Calle, sector, ciudad" />
              {errors.direccionAdulto && <p className="text-red-500 text-xs mt-1">{errors.direccionAdulto}</p>}
            </div>

            {/* Archivos adulto */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FileDropZone
                label="Foto (cara, fondo blanco) *"
                files={formData.fotoAdulto ? [formData.fotoAdulto] : []}
                previews={formData.fotoAdultoPreview ? [formData.fotoAdultoPreview] : []}
                error={errors.fotoAdulto}
                accept="image/*"
                hint={`Formatos: JPG, PNG · Máx. ${MAX_FILE_SIZE_MB} MB`}
                onFiles={(fs) => handleAdultoFoto(fs[0] ?? null)}
                onRemove={handleAdultoFotoRemove}
              />
              <FileDropZone
                label="Cédula *"
                files={formData.cedulaAdulto ? [formData.cedulaAdulto] : []}
                previews={formData.cedulaAdultoPreview ? [formData.cedulaAdultoPreview] : []}
                error={errors.cedulaAdulto}
                accept="image/*,.pdf"
                hint={`Formatos: JPG, PNG, PDF · Máx. ${MAX_FILE_SIZE_MB} MB`}
                onFiles={(fs) => handleAdultoDocumento('cedulaAdulto', fs[0] ?? null)}
                onRemove={() => handleAdultoDocumentoRemove('cedulaAdulto')}
              />
              <FileDropZone
                label="Pasaporte *"
                files={formData.pasaporteAdulto ? [formData.pasaporteAdulto] : []}
                previews={formData.pasaporteAdultoPreview ? [formData.pasaporteAdultoPreview] : []}
                error={errors.pasaporteAdulto}
                accept="image/*,.pdf"
                hint={`Formatos: JPG, PNG, PDF · Máx. ${MAX_FILE_SIZE_MB} MB`}
                onFiles={(fs) => handleAdultoDocumento('pasaporteAdulto', fs[0] ?? null)}
                onRemove={() => handleAdultoDocumentoRemove('pasaporteAdulto')}
              />
            </div>

            {tipoRegistro === 'familiar' && (
              <div className="border-t pt-4 mt-2">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h4 className="font-semibold text-blue-800">Datos de los hijos</h4>
                  <p className="text-sm text-blue-600">Agrega uno o más hijos. Los campos marcados con * son obligatorios.</p>
                </div>

                {formData.hijos.map((hijo, index) => (
                  <div key={hijo.id} className="border border-stone-200 rounded-lg p-4 space-y-3 relative">
                    {formData.hijos.length > 1 && (
                      <button type="button" onClick={() => eliminarHijo(hijo.id)}
                        className="absolute top-2 right-2 text-red-500 hover:text-red-700 text-sm">✕ Eliminar</button>
                    )}
                    <h5 className="font-medium text-stone-700">Hijo #{index + 1}</h5>
                    <div>
                      <label className="block text-sm font-medium text-stone-500 mb-1">Nombre y Apellido <span className="text-red-500">*</span></label>
                      <input type="text" value={hijo.nombre} onChange={(e) => handleHijoChange(hijo.id, 'nombre', e.target.value)}
                        className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.hijos?.[index]?.nombre ? 'border-red-500' : 'border-brand-accent/60'}`} />
                      {errors.hijos?.[index]?.nombre && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.nombre}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-500 mb-1">Correo del hijo (opcional)</label>
                      <input type="email" value={hijo.email}
                        onChange={(e) => {
                          const value = e.target.value;
                          handleHijoChange(hijo.id, 'email', value);
                          if (errors.hijos?.[index]?.email) setHijoError(hijo.id, 'email', mensajeEmailOpcional(value));
                        }}
                        onBlur={(e) => setHijoError(hijo.id, 'email', mensajeEmailOpcional(e.target.value))}
                        className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.hijos?.[index]?.email ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="correo@ejemplo.com" />
                      {errors.hijos?.[index]?.email && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.email}</p>}
                      <p className="text-xs text-stone-400 mt-1">Si tiene correo propio podrá tener su propia cuenta; si no, el padre lo verá desde su cuenta.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-500 mb-1">Fecha de Nacimiento <span className="text-red-500">*</span></label>
                      <DatePicker
                        variant="light"
                        captionLayout="dropdown"
                        value={hijo.fechaNacimiento}
                        max={fechaMaximaNacimiento()}
                        className={errors.hijos?.[index]?.fechaNacimiento ? 'border-red-500' : undefined}
                        onChange={(value) => {
                          handleHijoChange(hijo.id, 'fechaNacimiento', value);
                          setHijoError(hijo.id, 'fechaNacimiento', mensajeFechaNacimiento(value));
                        }}
                      />
                      {errors.hijos?.[index]?.fechaNacimiento && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.fechaNacimiento}</p>}
                      <p className="text-xs text-stone-400 mt-1">No se admiten menores de {EDAD_MINIMA_ANIOS} años.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-500 mb-1">Sexo <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <select value={hijo.sexo} onChange={(e) => handleHijoChange(hijo.id, 'sexo', e.target.value)}
                          className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.sexo ? 'border-red-500' : 'border-brand-accent/60'}`}>
                          <option value="">Selecciona...</option>
                          <option value="Masculino">Masculino</option>
                          <option value="Femenino">Femenino</option>
                        </select>
                        <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                      {errors.hijos?.[index]?.sexo && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.sexo}</p>}
                    </div>
                    <KaratePrevioFields
                      name={`practico-karate-hijo-${hijo.id}`}
                      practico={hijo.practicoKarate}
                      kyu={hijo.kyu}
                      error={errors.hijos?.[index]?.kyu}
                      onPractico={(value) => handleHijoChange(hijo.id, 'practicoKarate', value)}
                      onKyu={(value) => handleHijoChange(hijo.id, 'kyu', value)}
                    />
                    <div>
                      <label className="block text-sm font-medium text-stone-500 mb-1">Tipo de Sangre <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <select value={hijo.tipoSangre} onChange={(e) => handleHijoChange(hijo.id, 'tipoSangre', e.target.value)}
                          className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.tipoSangre ? 'border-red-500' : 'border-brand-accent/60'}`}>
                          <option value="">Selecciona...</option>
                          {TIPOS_SANGRE.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                        <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                      {errors.hijos?.[index]?.tipoSangre && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.tipoSangre}</p>}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-stone-500 mb-1">Altura (cm) <span className="text-red-500">*</span></label>
                        <input type="number" min="50" max="250" value={hijo.altura}
                          onChange={(e) => {
                            const value = e.target.value;
                            handleHijoChange(hijo.id, 'altura', value);
                            if (errors.hijos?.[index]?.altura) setHijoError(hijo.id, 'altura', mensajeAltura(value));
                          }}
                          onBlur={(e) => setHijoError(hijo.id, 'altura', mensajeAltura(e.target.value))}
                          className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.hijos?.[index]?.altura ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="Ej: 130" />
                        {errors.hijos?.[index]?.altura && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.altura}</p>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-stone-500 mb-1">Talla de Pantalón <span className="text-red-500">*</span></label>
                        <div className="relative">
                          <select value={hijo.tallaPantalon} onChange={(e) => handleHijoChange(hijo.id, 'tallaPantalon', e.target.value)}
                            className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.tallaPantalon ? 'border-red-500' : 'border-brand-accent/60'}`}>
                            <option value="">Selecciona...</option>
                            {TALLAS_ROPA.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                        {errors.hijos?.[index]?.tallaPantalon && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.tallaPantalon}</p>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-stone-500 mb-1">Talla de T-shirt <span className="text-red-500">*</span></label>
                        <div className="relative">
                          <select value={hijo.tallaCamiseta} onChange={(e) => handleHijoChange(hijo.id, 'tallaCamiseta', e.target.value)}
                            className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.tallaCamiseta ? 'border-red-500' : 'border-brand-accent/60'}`}>
                            <option value="">Selecciona...</option>
                            {TALLAS_ROPA.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                        {errors.hijos?.[index]?.tallaCamiseta && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.tallaCamiseta}</p>}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <FileDropZone
                        label="Foto (cara, fondo blanco) *"
                        files={hijo.foto ? [hijo.foto] : []}
                        previews={hijo.fotoPreview ? [hijo.fotoPreview] : []}
                        error={errors.hijos?.[index]?.foto}
                        accept="image/*"
                        hint={`Formatos: JPG, PNG · Máx. ${MAX_FILE_SIZE_MB} MB`}
                        onFiles={(fs) => handleHijoFoto(hijo.id, fs[0] ?? null)}
                        onRemove={() => handleHijoFotoRemove(hijo.id)}
                      />
                      <FileDropZone
                        label="Partida de Nacimiento *"
                        files={hijo.partidaNacimiento ? [hijo.partidaNacimiento] : []}
                        previews={hijo.partidaPreview ? [hijo.partidaPreview] : []}
                        error={errors.hijos?.[index]?.partidaNacimiento}
                        accept="image/*,.pdf"
                        hint={`Formatos: JPG, PNG, PDF · Máx. ${MAX_FILE_SIZE_MB} MB`}
                        onFiles={(fs) => handleHijoDocumento(hijo.id, 'partidaNacimiento', fs[0] ?? null)}
                        onRemove={() => handleHijoDocumentoRemove(hijo.id, 'partidaNacimiento')}
                      />
                      <FileDropZone
                        label="Pasaporte (opcional)"
                        files={hijo.pasaporte ? [hijo.pasaporte] : []}
                        previews={hijo.pasaportePreview ? [hijo.pasaportePreview] : []}
                        error={errors.hijos?.[index]?.pasaporte}
                        accept="image/*,.pdf"
                        hint={`Formatos: JPG, PNG, PDF · Máx. ${MAX_FILE_SIZE_MB} MB`}
                        onFiles={(fs) => handleHijoDocumento(hijo.id, 'pasaporte', fs[0] ?? null)}
                        onRemove={() => handleHijoDocumentoRemove(hijo.id, 'pasaporte')}
                      />
                    </div>
                  </div>
                ))}

                <button type="button" onClick={agregarHijo}
                  className="w-full py-2 border-2 border-dashed border-brand-accent text-brand-accent rounded-lg hover:bg-brand-accent/5 transition font-medium">
                  + Agregar otro hijo
                </button>
              </div>
            )}
          </div>
          </div>
        ) : (
          // ===== MENOR =====
          <div className="space-y-6">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h4 className="font-semibold text-blue-800">Datos de los hijos</h4>
              <p className="text-sm text-blue-600">Agrega uno o más hijos. Los campos marcados con * son obligatorios.</p>
            </div>

            {formData.hijos.map((hijo, index) => (
              <div key={hijo.id} className="border border-stone-200 rounded-lg p-4 space-y-3 relative">
                {formData.hijos.length > 1 && (
                  <button type="button" onClick={() => eliminarHijo(hijo.id)}
                    className="absolute top-2 right-2 text-red-500 hover:text-red-700 text-sm">✕ Eliminar</button>
                )}
                <h5 className="font-medium text-stone-700">Hijo #{index + 1}</h5>
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Nombre y Apellido <span className="text-red-500">*</span></label>
                  <input type="text" value={hijo.nombre} onChange={(e) => handleHijoChange(hijo.id, 'nombre', e.target.value)}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.hijos?.[index]?.nombre ? 'border-red-500' : 'border-brand-accent/60'}`} />
                  {errors.hijos?.[index]?.nombre && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.nombre}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Correo del hijo (opcional)</label>
                  <input type="email" value={hijo.email}
                    onChange={(e) => {
                      const value = e.target.value;
                      handleHijoChange(hijo.id, 'email', value);
                      if (errors.hijos?.[index]?.email) setHijoError(hijo.id, 'email', mensajeEmailOpcional(value));
                    }}
                    onBlur={(e) => setHijoError(hijo.id, 'email', mensajeEmailOpcional(e.target.value))}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.hijos?.[index]?.email ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="correo@ejemplo.com" />
                  {errors.hijos?.[index]?.email && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.email}</p>}
                  <p className="text-xs text-stone-400 mt-1">Si tiene correo propio podrá tener su propia cuenta; si no, el padre lo verá desde su cuenta.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Fecha de Nacimiento <span className="text-red-500">*</span></label>
                  <DatePicker
                    variant="light"
                    captionLayout="dropdown"
                    value={hijo.fechaNacimiento}
                    max={fechaMaximaNacimiento()}
                    className={errors.hijos?.[index]?.fechaNacimiento ? 'border-red-500' : undefined}
                    onChange={(value) => {
                      handleHijoChange(hijo.id, 'fechaNacimiento', value);
                      setHijoError(hijo.id, 'fechaNacimiento', mensajeFechaNacimiento(value));
                    }}
                  />
                  {errors.hijos?.[index]?.fechaNacimiento && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.fechaNacimiento}</p>}
                  <p className="text-xs text-stone-400 mt-1">No se admiten menores de {EDAD_MINIMA_ANIOS} años.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Sexo <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <select value={hijo.sexo} onChange={(e) => handleHijoChange(hijo.id, 'sexo', e.target.value)}
                      className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.sexo ? 'border-red-500' : 'border-brand-accent/60'}`}>
                      <option value="">Selecciona...</option>
                      <option value="Masculino">Masculino</option>
                      <option value="Femenino">Femenino</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {errors.hijos?.[index]?.sexo && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.sexo}</p>}
                </div>
                <KaratePrevioFields
                  name={`practico-karate-hijo-${hijo.id}`}
                  practico={hijo.practicoKarate}
                  kyu={hijo.kyu}
                  error={errors.hijos?.[index]?.kyu}
                  onPractico={(value) => handleHijoChange(hijo.id, 'practicoKarate', value)}
                  onKyu={(value) => handleHijoChange(hijo.id, 'kyu', value)}
                />
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Tipo de Sangre <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <select value={hijo.tipoSangre} onChange={(e) => handleHijoChange(hijo.id, 'tipoSangre', e.target.value)}
                      className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.tipoSangre ? 'border-red-500' : 'border-brand-accent/60'}`}>
                      <option value="">Selecciona...</option>
                      {TIPOS_SANGRE.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {errors.hijos?.[index]?.tipoSangre && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.tipoSangre}</p>}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-stone-500 mb-1">Altura (cm) <span className="text-red-500">*</span></label>
                    <input type="number" min="50" max="250" value={hijo.altura}
                      onChange={(e) => {
                        const value = e.target.value;
                        handleHijoChange(hijo.id, 'altura', value);
                        if (errors.hijos?.[index]?.altura) setHijoError(hijo.id, 'altura', mensajeAltura(value));
                      }}
                      onBlur={(e) => setHijoError(hijo.id, 'altura', mensajeAltura(e.target.value))}
                      className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.hijos?.[index]?.altura ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="Ej: 130" />
                    {errors.hijos?.[index]?.altura && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.altura}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-stone-500 mb-1">Talla de Pantalón <span className="text-red-500">*</span></label>
                    <div className="relative">
                      <select value={hijo.tallaPantalon} onChange={(e) => handleHijoChange(hijo.id, 'tallaPantalon', e.target.value)}
                        className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.tallaPantalon ? 'border-red-500' : 'border-brand-accent/60'}`}>
                        <option value="">Selecciona...</option>
                        {TALLAS_ROPA.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    {errors.hijos?.[index]?.tallaPantalon && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.tallaPantalon}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-stone-500 mb-1">Talla de T-shirt <span className="text-red-500">*</span></label>
                    <div className="relative">
                      <select value={hijo.tallaCamiseta} onChange={(e) => handleHijoChange(hijo.id, 'tallaCamiseta', e.target.value)}
                        className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.tallaCamiseta ? 'border-red-500' : 'border-brand-accent/60'}`}>
                        <option value="">Selecciona...</option>
                        {TALLAS_ROPA.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    {errors.hijos?.[index]?.tallaCamiseta && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.tallaCamiseta}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <FileDropZone
                    label="Foto (cara, fondo blanco) *"
                    files={hijo.foto ? [hijo.foto] : []}
                    previews={hijo.fotoPreview ? [hijo.fotoPreview] : []}
                    error={errors.hijos?.[index]?.foto}
                    accept="image/*"
                    hint={`Formatos: JPG, PNG · Máx. ${MAX_FILE_SIZE_MB} MB`}
                    onFiles={(fs) => handleHijoFoto(hijo.id, fs[0] ?? null)}
                    onRemove={() => handleHijoFotoRemove(hijo.id)}
                  />
                  <FileDropZone
                    label="Partida de Nacimiento *"
                    files={hijo.partidaNacimiento ? [hijo.partidaNacimiento] : []}
                    previews={hijo.partidaPreview ? [hijo.partidaPreview] : []}
                    error={errors.hijos?.[index]?.partidaNacimiento}
                    accept="image/*,.pdf"
                    hint={`Formatos: JPG, PNG, PDF · Máx. ${MAX_FILE_SIZE_MB} MB`}
                    onFiles={(fs) => handleHijoDocumento(hijo.id, 'partidaNacimiento', fs[0] ?? null)}
                    onRemove={() => handleHijoDocumentoRemove(hijo.id, 'partidaNacimiento')}
                  />
                  <FileDropZone
                    label="Pasaporte (opcional)"
                    files={hijo.pasaporte ? [hijo.pasaporte] : []}
                    previews={hijo.pasaportePreview ? [hijo.pasaportePreview] : []}
                    error={errors.hijos?.[index]?.pasaporte}
                    accept="image/*,.pdf"
                    hint={`Formatos: JPG, PNG, PDF · Máx. ${MAX_FILE_SIZE_MB} MB`}
                    onFiles={(fs) => handleHijoDocumento(hijo.id, 'pasaporte', fs[0] ?? null)}
                    onRemove={() => handleHijoDocumentoRemove(hijo.id, 'pasaporte')}
                  />
                </div>
              </div>
            ))}

            <button type="button" onClick={agregarHijo}
              className="w-full py-2 border-2 border-dashed border-brand-accent text-brand-accent rounded-lg hover:bg-brand-accent/5 transition font-medium">
              + Agregar otro hijo
            </button>

            {/* Datos de padres */}
            <div className="border-t pt-4 mt-4">
              <h4 className="text-lg font-medium text-stone-700 mb-3">Datos de los Padres/Tutores <span className="text-red-500">*</span></h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Nombre de la Madre</label>
                  <input type="text" name="nombreMadre" value={formData.nombreMadre} onChange={handleChange}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.nombreMadre ? 'border-red-500' : 'border-brand-accent/60'}`} />
                  {errors.nombreMadre && <p className="text-red-500 text-xs mt-1">{errors.nombreMadre}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Teléfono de la Madre</label>
                  <input type="tel" inputMode="tel" maxLength={20} name="telefonoMadre" value={formData.telefonoMadre} onChange={handleChange} onBlur={handleBlur}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.telefonoMadre ? 'border-red-500' : 'border-brand-accent/60'}`} />
                  {errors.telefonoMadre && <p className="text-red-500 text-xs mt-1">{errors.telefonoMadre}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Nombre del Padre</label>
                  <input type="text" name="nombrePadre" value={formData.nombrePadre} onChange={handleChange}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.nombrePadre ? 'border-red-500' : 'border-brand-accent/60'}`} />
                  {errors.nombrePadre && <p className="text-red-500 text-xs mt-1">{errors.nombrePadre}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">Teléfono del Padre</label>
                  <input type="tel" inputMode="tel" maxLength={20} name="telefonoPadre" value={formData.telefonoPadre} onChange={handleChange} onBlur={handleBlur}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.telefonoPadre ? 'border-red-500' : 'border-brand-accent/60'}`} />
                  {errors.telefonoPadre && <p className="text-red-500 text-xs mt-1">{errors.telefonoPadre}</p>}
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-stone-500 mb-1">Dirección de la Familia <span className="text-red-500">*</span></label>
                  <input type="text" name="direccionPadres" value={formData.direccionPadres} onChange={handleChange}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.direccionPadres ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="Calle, sector, ciudad" />
                  {errors.direccionPadres && <p className="text-red-500 text-xs mt-1">{errors.direccionPadres}</p>}
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-stone-500 mb-1">Email <span className="text-red-500">*</span></label>
                  <input type="email" name="email" value={formData.email} onChange={handleChange} onBlur={handleBlur}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.email ? 'border-red-500' : 'border-brand-accent/60'}`} placeholder="correo@ejemplo.com" />
                  {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderStepHabitos = () => {
    const esAdulto = formData.tipoRegistro === 'adulto';
    const esFamiliar = formData.tipoRegistro === 'familiar';
    const esAdultoBlock = esAdulto || esFamiliar;
    const tieneHijos = formData.tipoRegistro === 'menor' || esFamiliar;

    return (
      <div className="space-y-6">
        <h3 className="text-xl font-semibold text-stone-800 border-b pb-3">Hábitos y bienestar</h3>

        {esAdultoBlock && (
          <div className="border border-stone-200 rounded-lg p-4 space-y-6">
            <h5 className="font-medium text-stone-700">{esFamiliar ? 'Datos del tutor (adulto)' : 'Sobre ti'}</h5>

            {/* Hogar y salud */}
            <div className="bg-stone-50 border border-brand-accent/30 rounded-lg p-4 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">Hogar y salud</p>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">Estado civil / composición del hogar <span className="text-red-500">*</span></label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ESTADO_CIVIL_HOGAR.map(opcion => (
                    <label key={opcion} className="flex items-center p-2.5 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="checkbox" checked={formData.estadoCivilHogar.includes(opcion)} onChange={() => handleMultiSelect('estadoCivilHogar', opcion)} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500 rounded" />
                      <span className="text-stone-500 text-sm">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.estadoCivilHogar && <p className="text-red-500 text-xs mt-1">{errors.estadoCivilHogar}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Tiene personas a su cargo? (hijos, padres mayores, etc.) <span className="text-red-500">*</span></label>
                <div className="flex gap-4 flex-wrap">
                  {['Si', 'No'].map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="personasACargo" checked={formData.personasACargo === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.personasACargo && <p className="text-red-500 text-xs mt-1">{errors.personasACargo}</p>}
                {formData.personasACargo === 'Si' && (
                  <input type="text" name="personasACargoDetalle" value={formData.personasACargoDetalle} onChange={handleChange} maxLength={300} placeholder="¿Quiénes?"
                    className={`mt-2 w-full px-4 py-2 border rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.personasACargoDetalle ? 'border-red-500' : 'border-brand-accent/60'}`} />
                )}
                {errors.personasACargoDetalle && <p className="text-red-500 text-xs mt-1">{errors.personasACargoDetalle}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Tiene alguna lesión, condición médica o limitación física que debamos conocer? <span className="text-red-500">*</span></label>
                <textarea name="condicionMedicaAdulto" value={formData.condicionMedicaAdulto} onChange={handleChange} maxLength={2000} rows={2}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.condicionMedicaAdulto ? 'border-red-500' : 'border-brand-accent/60'}`} />
                <p className="text-xs text-stone-400 mt-1">Si no hay ninguna, escribe &quot;Ninguna&quot;.</p>
                {errors.condicionMedicaAdulto && <p className="text-red-500 text-xs mt-1">{errors.condicionMedicaAdulto}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Toma algún medicamento de forma regular? <span className="text-red-500">*</span></label>
                <div className="flex gap-4 flex-wrap">
                  {['Si', 'No'].map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="medicamentos" checked={formData.medicamentos === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.medicamentos && <p className="text-red-500 text-xs mt-1">{errors.medicamentos}</p>}
                {formData.medicamentos === 'Si' && (
                  <input type="text" name="medicamentosDetalle" value={formData.medicamentosDetalle} onChange={handleChange} maxLength={300} placeholder="¿Cuáles?"
                    className={`mt-2 w-full px-4 py-2 border rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.medicamentosDetalle ? 'border-red-500' : 'border-brand-accent/60'}`} />
                )}
                {errors.medicamentosDetalle && <p className="text-red-500 text-xs mt-1">{errors.medicamentosDetalle}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Ha recibido o recibe apoyo psicológico actualmente? <span className="text-red-500">*</span></label>
                <div className="flex gap-4 flex-wrap">
                  {['Si', 'No'].map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="apoyoPsicologicoAdulto" checked={formData.apoyoPsicologicoAdulto === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.apoyoPsicologicoAdulto && <p className="text-red-500 text-xs mt-1">{errors.apoyoPsicologicoAdulto}</p>}
                {formData.apoyoPsicologicoAdulto === 'Si' && (
                  <input type="text" name="apoyoPsicologicoAdultoDetalle" value={formData.apoyoPsicologicoAdultoDetalle} onChange={handleChange} maxLength={300} placeholder="Detalle (opcional)"
                    className="mt-2 w-full px-4 py-2 border border-brand-accent/60 rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition" />
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">¿Cuántas horas duerme en promedio? <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <select name="horasSuenoAdulto" value={formData.horasSuenoAdulto} onChange={handleChange}
                      className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.horasSuenoAdulto ? 'border-red-500' : 'border-brand-accent/60'}`}>
                      <option value="">Selecciona...</option>
                      {HORAS_SUENO.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {errors.horasSuenoAdulto && <p className="text-red-500 text-xs mt-1">{errors.horasSuenoAdulto}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">¿Cuánto tiempo pasa frente a pantallas fuera del trabajo? <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <select name="tiempoPantallasAdulto" value={formData.tiempoPantallasAdulto} onChange={handleChange}
                      className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.tiempoPantallasAdulto ? 'border-red-500' : 'border-brand-accent/60'}`}>
                      <option value="">Selecciona...</option>
                      {TIEMPO_PANTALLAS.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {errors.tiempoPantallasAdulto && <p className="text-red-500 text-xs mt-1">{errors.tiempoPantallasAdulto}</p>}
                </div>
              </div>
            </div>

            {/* Actividad y experiencia previa */}
            <div className="bg-stone-50 border border-brand-accent/30 rounded-lg p-4 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">Actividad y experiencia previa</p>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Ha practicado karate u otro arte marcial antes? ¿Cuánto tiempo y cuándo? <span className="text-red-500">*</span></label>
                <div className="flex gap-4 flex-wrap">
                  {['Si', 'No'].map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="otrasArtesMarciales" checked={formData.otrasArtesMarciales === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.otrasArtesMarciales && <p className="text-red-500 text-xs mt-1">{errors.otrasArtesMarciales}</p>}
                {formData.otrasArtesMarciales === 'Si' && (
                  <div className="mt-2 space-y-2">
                    <input type="text" name="otrasArtesMarcialesDetalle" value={formData.otrasArtesMarcialesDetalle} onChange={handleChange} maxLength={300} placeholder="¿Cuál(es) arte(s) marcial(es)?"
                      className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.otrasArtesMarcialesDetalle ? 'border-red-500' : 'border-brand-accent/60'}`} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <div className="relative">
                        <select name="tiempoPracticaArteMarcial" value={formData.tiempoPracticaArteMarcial} onChange={handleChange}
                          className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.tiempoPracticaArteMarcial ? 'border-red-500' : 'border-brand-accent/60'}`}>
                          <option value="">¿Cuánto tiempo?</option>
                          {TIEMPO_ARTE_MARCIAL.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                        <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                      <div className="relative">
                        <select name="cuandoPracticoArteMarcial" value={formData.cuandoPracticoArteMarcial} onChange={handleChange}
                          className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.cuandoPracticoArteMarcial ? 'border-red-500' : 'border-brand-accent/60'}`}>
                          <option value="">¿Cuándo?</option>
                          {CUANDO_ARTE_MARCIAL.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                        <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                )}
                {errors.otrasArtesMarcialesDetalle && <p className="text-red-500 text-xs mt-1">{errors.otrasArtesMarcialesDetalle}</p>}
                {errors.tiempoPracticaArteMarcial && <p className="text-red-500 text-xs mt-1">{errors.tiempoPracticaArteMarcial}</p>}
                {errors.cuandoPracticoArteMarcial && <p className="text-red-500 text-xs mt-1">{errors.cuandoPracticoArteMarcial}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Practica actualmente algún deporte o actividad física? <span className="text-red-500">*</span></label>
                <div className="flex gap-4 flex-wrap">
                  {['Si', 'No'].map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="practicaDeporte" checked={formData.practicaDeporte === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.practicaDeporte && <p className="text-red-500 text-xs mt-1">{errors.practicaDeporte}</p>}
                {formData.practicaDeporte === 'Si' && (
                  <input type="text" name="practicaDeporteDetalle" value={formData.practicaDeporteDetalle} onChange={handleChange} maxLength={300} placeholder="¿Cuál(es)?"
                    className={`mt-2 w-full px-4 py-2 border rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.practicaDeporteDetalle ? 'border-red-500' : 'border-brand-accent/60'}`} />
                )}
                {errors.practicaDeporteDetalle && <p className="text-red-500 text-xs mt-1">{errors.practicaDeporteDetalle}</p>}
              </div>
            </div>

            {/* Motivación y expectativas */}
            <div className="bg-stone-50 border border-brand-accent/30 rounded-lg p-4 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">Motivación y expectativas</p>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Por qué quiere practicar karate? <span className="text-red-500">*</span></label>
                <textarea name="motivoPractica" value={formData.motivoPractica} onChange={handleChange} maxLength={2000} rows={3}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.motivoPractica ? 'border-red-500' : 'border-brand-accent/60'}`} />
                {errors.motivoPractica && <p className="text-red-500 text-xs mt-1">{errors.motivoPractica}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Qué espera lograr en 6 meses? <span className="text-red-500">*</span></label>
                <textarea name="expectativasAdulto6Meses" value={formData.expectativasAdulto6Meses} onChange={handleChange} maxLength={2000} rows={3}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.expectativasAdulto6Meses ? 'border-red-500' : 'border-brand-accent/60'}`} />
                {errors.expectativasAdulto6Meses && <p className="text-red-500 text-xs mt-1">{errors.expectativasAdulto6Meses}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Por qué ahora y no antes? <span className="text-red-500">*</span></label>
                <textarea name="porQueAhora" value={formData.porQueAhora} onChange={handleChange} maxLength={2000} rows={2}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.porQueAhora ? 'border-red-500' : 'border-brand-accent/60'}`} />
                {errors.porQueAhora && <p className="text-red-500 text-xs mt-1">{errors.porQueAhora}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Alguien lo influyó para inscribirse? (pareja, amigo, serie, médico) <span className="text-red-500">*</span></label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {INFLUENCIA_INSCRIPCION.map(opcion => (
                    <label key={opcion} className="flex items-center p-2.5 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="checkbox" checked={formData.influenciaInscripcion.includes(opcion)} onChange={() => handleMultiSelect('influenciaInscripcion', opcion)} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500 rounded" />
                      <span className="text-stone-500 text-sm">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.influenciaInscripcion && <p className="text-red-500 text-xs mt-1">{errors.influenciaInscripcion}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Qué haría si en 3 meses no ve resultados? <span className="text-red-500">*</span></label>
                <div className="relative">
                  <select name="siNoVeResultados" value={formData.siNoVeResultados} onChange={handleChange}
                    className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.siNoVeResultados ? 'border-red-500' : 'border-brand-accent/60'}`}>
                    <option value="">Selecciona...</option>
                    {SI_NO_VE_RESULTADOS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {errors.siNoVeResultados && <p className="text-red-500 text-xs mt-1">{errors.siNoVeResultados}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Busca competir, defenderse, entrenar por salud, o desarrollarse personalmente? <span className="text-red-500">*</span></label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {OBJETIVO_PRINCIPAL.map(opcion => (
                    <label key={opcion} className="flex items-center p-2.5 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="checkbox" checked={formData.objetivoPrincipal.includes(opcion)} onChange={() => handleMultiSelect('objetivoPrincipal', opcion)} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500 rounded" />
                      <span className="text-stone-500 text-sm">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.objetivoPrincipal && <p className="text-red-500 text-xs mt-1">{errors.objetivoPrincipal}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Qué espera del instructor? <span className="text-red-500">*</span></label>
                <textarea name="queEsperaInstructor" value={formData.queEsperaInstructor} onChange={handleChange} maxLength={2000} rows={2}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.queEsperaInstructor ? 'border-red-500' : 'border-brand-accent/60'}`} />
                {errors.queEsperaInstructor && <p className="text-red-500 text-xs mt-1">{errors.queEsperaInstructor}</p>}
              </div>
            </div>

            {/* Actitud y dojo */}
            <div className="bg-stone-50 border border-brand-accent/30 rounded-lg p-4 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">Actitud y dojo</p>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Cómo describiría su nivel de estrés actual? <span className="text-red-500">*</span></label>
                <div className="flex gap-4 flex-wrap">
                  {NIVEL_ESTRES.map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="nivelEstres" checked={formData.nivelEstres === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.nivelEstres && <p className="text-red-500 text-xs mt-1">{errors.nivelEstres}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Cómo maneja la frustración o el fracaso? <span className="text-red-500">*</span></label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MANEJO_FRUSTRACION.map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="manejoFrustracion" checked={formData.manejoFrustracion === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500 text-sm">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.manejoFrustracion && <p className="text-red-500 text-xs mt-1">{errors.manejoFrustracion}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Cómo reacciona ante la corrección o la crítica? <span className="text-red-500">*</span></label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {REACCION_CRITICA.map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="reaccionCritica" checked={formData.reaccionCritica === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500 text-sm">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.reaccionCritica && <p className="text-red-500 text-xs mt-1">{errors.reaccionCritica}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Qué imagen tiene del karate tradicional? <span className="text-red-500">*</span></label>
                <textarea name="imagenKarate" value={formData.imagenKarate} onChange={handleChange} maxLength={2000} rows={2}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.imagenKarate ? 'border-red-500' : 'border-brand-accent/60'}`} />
                {errors.imagenKarate && <p className="text-red-500 text-xs mt-1">{errors.imagenKarate}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-500 mb-2">¿Está dispuesto a respetar la etiqueta, jerarquía y rituales del dojo? <span className="text-red-500">*</span></label>
                <div className="flex gap-4 flex-wrap">
                  {['Si', 'No'].map(opcion => (
                    <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                      <input type="radio" name="disposicionEtiqueta" checked={formData.disposicionEtiqueta === opcion} onChange={handleChange} value={opcion} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                      <span className="text-stone-500">{opcion}</span>
                    </label>
                  ))}
                </div>
                {errors.disposicionEtiqueta && <p className="text-red-500 text-xs mt-1">{errors.disposicionEtiqueta}</p>}
              </div>
            </div>
          </div>
        )}

        {tieneHijos && (
          <>
            <div className="bg-stone-50 border border-brand-accent/30 rounded-lg p-4 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">Sobre el niño(a)</p>
              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Por qué quieres inscribir a tu hijo(a) en karate? <span className="text-red-500">*</span></label>
                <textarea name="motivoInscripcion" value={formData.motivoInscripcion} onChange={handleChange} maxLength={2000} rows={3}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.motivoInscripcion ? 'border-red-500' : 'border-brand-accent/60'}`} />
                {errors.motivoInscripcion && <p className="text-red-500 text-xs mt-1">{errors.motivoInscripcion}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿Qué esperas que tu hijo(a) logre en 6 meses? <span className="text-red-500">*</span></label>
                <textarea name="expectativas6Meses" value={formData.expectativas6Meses} onChange={handleChange} maxLength={2000} rows={3}
                  className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.expectativas6Meses ? 'border-red-500' : 'border-brand-accent/60'}`} />
                {errors.expectativas6Meses && <p className="text-red-500 text-xs mt-1">{errors.expectativas6Meses}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-stone-500 mb-1">¿El niño(a) quiere practicar karate o es una decisión principalmente adulta? <span className="text-red-500">*</span></label>
                <div className="relative">
                  <select name="interesNino" value={formData.interesNino} onChange={handleChange}
                    className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.interesNino ? 'border-red-500' : 'border-brand-accent/60'}`}>
                    <option value="">Selecciona...</option>
                    <option value="Tiene interés propio">Tiene interés propio</option>
                    <option value="Es una decisión compartida">Es una decisión compartida</option>
                    <option value="Es una decisión principalmente adulta">Es una decisión principalmente adulta</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {errors.interesNino && <p className="text-red-500 text-xs mt-1">{errors.interesNino}</p>}
              </div>
            </div>

            {formData.hijos.map((hijo, index) => (
              <div key={hijo.id} className="border border-stone-200 rounded-lg p-4 space-y-4">
                <h5 className="font-medium text-stone-700">{hijo.nombre.trim() || `Hijo #${index + 1}`}</h5>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-stone-500 mb-1">¿Cuántas horas duerme en promedio? <span className="text-red-500">*</span></label>
                    <div className="relative">
                      <select value={hijo.horasSueno} onChange={(e) => handleHijoChange(hijo.id, 'horasSueno', e.target.value)}
                        className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.horasSueno ? 'border-red-500' : 'border-brand-accent/60'}`}>
                        <option value="">Selecciona...</option>
                        {HORAS_SUENO.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    {errors.hijos?.[index]?.horasSueno && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.horasSueno}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-stone-500 mb-1">¿Cuánto tiempo pasa frente a pantallas al día? <span className="text-red-500">*</span></label>
                    <div className="relative">
                      <select value={hijo.tiempoPantallas} onChange={(e) => handleHijoChange(hijo.id, 'tiempoPantallas', e.target.value)}
                        className={`w-full px-4 py-2 pr-10 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition appearance-none ${errors.hijos?.[index]?.tiempoPantallas ? 'border-red-500' : 'border-brand-accent/60'}`}>
                        <option value="">Selecciona...</option>
                        {TIEMPO_PANTALLAS.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <ChevronDown className="w-4 h-4 text-stone-500 absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    {errors.hijos?.[index]?.tiempoPantallas && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.tiempoPantallas}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-2">¿Practica otros deportes o actividades extracurriculares? <span className="text-red-500">*</span></label>
                  <div className="flex gap-4 flex-wrap">
                    {['Si', 'No'].map(opcion => (
                      <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                        <input type="radio" checked={hijo.practicaOtrosDeportes === opcion} onChange={() => handleHijoChange(hijo.id, 'practicaOtrosDeportes', opcion)} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                        <span className="text-stone-500">{opcion}</span>
                      </label>
                    ))}
                  </div>
                  {errors.hijos?.[index]?.practicaOtrosDeportes && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.practicaOtrosDeportes}</p>}
                  {hijo.practicaOtrosDeportes === 'Si' && (
                    <input type="text" value={hijo.otrosDeportesDetalle} onChange={(e) => handleHijoChange(hijo.id, 'otrosDeportesDetalle', e.target.value)} maxLength={300}
                      placeholder="¿Cuáles?" className="mt-2 w-full px-4 py-2 border border-brand-accent/60 rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition" />
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-2">¿Ha recibido apoyo psicológico o psicopedagógico? <span className="text-red-500">*</span></label>
                  <div className="flex gap-4 flex-wrap">
                    {['Si', 'No'].map(opcion => (
                      <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                        <input type="radio" checked={hijo.apoyoPsicologico === opcion} onChange={() => handleHijoChange(hijo.id, 'apoyoPsicologico', opcion)} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                        <span className="text-stone-500">{opcion}</span>
                      </label>
                    ))}
                  </div>
                  {errors.hijos?.[index]?.apoyoPsicologico && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.apoyoPsicologico}</p>}
                  {hijo.apoyoPsicologico === 'Si' && (
                    <input type="text" value={hijo.apoyoPsicologicoDetalle} onChange={(e) => handleHijoChange(hijo.id, 'apoyoPsicologicoDetalle', e.target.value)} maxLength={300}
                      placeholder="Detalle (opcional)" className="mt-2 w-full px-4 py-2 border border-brand-accent/60 rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition" />
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-stone-500 mb-1">¿Hay algún diagnóstico o condición que debamos conocer? (TDAH, TEA, ansiedad, etc.) <span className="text-red-500">*</span></label>
                  <textarea value={hijo.condicionMedica} onChange={(e) => handleHijoChange(hijo.id, 'condicionMedica', e.target.value)} maxLength={2000} rows={2}
                    className={`w-full px-4 py-2 border rounded-lg bg-white text-stone-900 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition ${errors.hijos?.[index]?.condicionMedica ? 'border-red-500' : 'border-brand-accent/60'}`} />
                  <p className="text-xs text-stone-400 mt-1">Si no hay ninguna, escribe &quot;Ninguna&quot;.</p>
                  {errors.hijos?.[index]?.condicionMedica && <p className="text-red-500 text-xs mt-1">{errors.hijos?.[index]?.condicionMedica}</p>}
                </div>

                <div className="bg-stone-50 border border-brand-accent/30 rounded-lg p-4">
                  <label className="block text-sm font-medium text-stone-500 mb-3">¿Qué responsabilidades tiene en casa? <span className="text-red-500">*</span></label>
                  <div className="space-y-4">
                    {RESPONSABILIDADES_CASA.map((nivel) => (
                      <div key={nivel.grupo} className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">{nivel.grupo}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {nivel.opciones.map((opcion) => (
                            <label key={opcion} className="flex items-center p-2.5 border border-stone-200 rounded-lg bg-white hover:bg-stone-50 cursor-pointer transition">
                              <input type="checkbox" checked={hijo.responsabilidadesCasa.includes(opcion)} onChange={() => handleHijoResponsabilidad(hijo.id, opcion)} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500 rounded" />
                              <span className="text-stone-500 text-xs">{opcion}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {errors.hijos?.[index]?.responsabilidadesCasa && <p className="text-red-500 text-xs mt-2">{errors.hijos?.[index]?.responsabilidadesCasa}</p>}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    );
  };

  const renderStep2 = () => {
    const esAdulto = formData.tipoRegistro === 'adulto';

    return (
      <div className="space-y-6">
        <h3 className="text-xl font-semibold text-stone-800 border-b pb-3">Compromiso y Práctica</h3>

        <div>
          <label className="block text-sm font-medium text-stone-500 mb-2">
            ¿Cuántas horas a la semana {esAdulto ? 'puedes' : 'puede tu hijo(a)'} dedicar al entrenamiento y práctica del karate fuera del horario de clases? <span className="text-red-500">*</span>
          </label>
          <div className="space-y-2">
            {['Menos de 1 hora', '1-2 horas', '3-5 horas', 'Más de 5 horas'].map(opcion => (
              <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                <input type="radio" name="horasPractica" value={opcion} checked={formData.horasPractica === opcion} onChange={handleChange} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                <span className="text-stone-500">{opcion}</span>
              </label>
            ))}
          </div>
          {errors.horasPractica && <p className="text-red-500 text-xs mt-1">{errors.horasPractica}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-500 mb-2">
            {esAdulto ? '¿Tienes un espacio en casa adecuado para practicar?' : '¿Tu hijo(a) tiene un espacio en casa adecuado para practicar?'} <span className="text-red-500">*</span>
          </label>
          <div className="flex gap-4 flex-wrap">
            {['Si', 'No'].map(opcion => (
              <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                <input type="radio" name="espacioCasa" value={opcion} checked={formData.espacioCasa === opcion} onChange={handleChange} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                <span className="text-stone-500">{opcion}</span>
              </label>
            ))}
          </div>
          {errors.espacioCasa && <p className="text-red-500 text-xs mt-1">{errors.espacioCasa}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-500 mb-2">
            {esAdulto ? '¿Estás dispuesto(a) a comprometerte a practicar al menos 10-15 minutos al día fuera de las clases?' : '¿Estás dispuesto(a) como padre/madre a asegurar que tu hijo(a) practique al menos 10-15 minutos al día?'} <span className="text-red-500">*</span>
          </label>
          <div className="flex gap-4 flex-wrap">
            {['Si', 'No'].map(opcion => (
              <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                <input type="radio" name="compromisoDiario" value={opcion} checked={formData.compromisoDiario === opcion} onChange={handleChange} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                <span className="text-stone-500">{opcion}</span>
              </label>
            ))}
          </div>
          {errors.compromisoDiario && <p className="text-red-500 text-xs mt-1">{errors.compromisoDiario}</p>}
        </div>

        {!esAdulto && (
          <div>
            <label className="block text-sm font-medium text-stone-500 mb-2">
              Como padre/madre/tutor, ¿puedes asistir periódicamente a las clases o a los eventos para motivar a tu hijo(a)?
            </label>
            <div className="space-y-2">
              {['Sí, puedo asistir frecuentemente', 'Solo en algunas ocasiones', 'Me resulta difícil asistir'].map(opcion => (
                <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                  <input type="radio" name="asistenciaPadre" value={opcion} checked={formData.asistenciaPadre === opcion} onChange={handleChange} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                  <span className="text-stone-500">{opcion}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-stone-500 mb-2">
            {esAdulto ? '¿Cómo planeas motivarte para practicar en casa?' : '¿Cómo planeas motivar a tu hijo(a) para que practique en casa?'} <span className="text-red-500">*</span>
          </label>
          <div className="space-y-2">
            {[
              esAdulto ? 'Organizando un horario de práctica' : 'Ayudándolo a organizar un horario de práctica',
              esAdulto ? 'Practicando con compañeros o familia' : 'Practicando con él/ella',
              esAdulto ? 'Premiándome por mi esfuerzo' : 'Premiándolo de alguna forma por su esfuerzo',
              esAdulto ? 'Recordándome la importancia del compromiso' : 'Hablando con él/ella sobre la importancia del compromiso',
              'Otras'
            ].map(opcion => (
              <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                <input type="checkbox" checked={formData.metodoMotivacion.includes(opcion)} onChange={() => handleMultiSelect('metodoMotivacion', opcion)} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500 rounded" />
                <span className="text-stone-500">{opcion}</span>
              </label>
            ))}
          </div>
          {formData.metodoMotivacion.includes('Otras') && (
            <input type="text" name="otroMetodoMotivacion" value={formData.otroMetodoMotivacion} onChange={handleChange}
              placeholder="Especificar otro método..." className="mt-2 w-full px-4 py-2 border border-brand-accent/60 rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition" />
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-500 mb-2">
            {esAdulto ? '¿Por qué deseas practicar karate?' : '¿Por qué deseas que tu hijo/a practique karate?'} (Selecciona todas las que apliquen) <span className="text-red-500">*</span>
          </label>
          <div className="space-y-2">
            {['Mejorar la disciplina', 'Aprender defensa personal', 'Desarrollar confianza y autoestima', 'Mejorar la condición física'].map(opcion => (
              <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                <input type="checkbox" checked={formData.razonesKarate.includes(opcion)} onChange={() => handleMultiSelect('razonesKarate', opcion)} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500 rounded" />
                <span className="text-stone-500">{opcion}</span>
              </label>
            ))}
          </div>
          {errors.razonesKarate && <p className="text-red-500 text-xs mt-1">{errors.razonesKarate}</p>}
          <input type="text" name="otraRazon" value={formData.otraRazon} onChange={handleChange}
            placeholder="Otra razón..." className="mt-2 w-full px-4 py-2 border border-brand-accent/60 rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition" />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-500 mb-2">
            {esAdulto ? '¿Estás comprometido(a) a continuar con el entrenamiento incluso cuando surjan obstáculos como el cansancio, la falta de tiempo o la desmotivación?' : '¿Estás comprometido(a) como padre/madre a apoyar a tu hijo(a) para que continúe con el entrenamiento incluso cuando surjan obstáculos?'} <span className="text-red-500">*</span>
          </label>
          <div className="space-y-2">
            {[
              esAdulto ? 'Sí, entiendo que el progreso requiere constancia' : 'Sí, entiendo que el progreso requiere constancia y apoyo',
              'Dependerá de las circunstancias',
              'No estoy seguro'
            ].map(opcion => (
              <label key={opcion} className="flex items-center p-3 border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer transition">
                <input type="radio" name="compromisoObstaculos" value={opcion} checked={formData.compromisoObstaculos === opcion} onChange={handleChange} className="mr-3 h-4 w-4 text-red-600 focus:ring-red-500" />
                <span className="text-stone-500">{opcion}</span>
              </label>
            ))}
          </div>
          {errors.compromisoObstaculos && <p className="text-red-500 text-xs mt-1">{errors.compromisoObstaculos}</p>}
        </div>
      </div>
    );
  };

  const renderStep3 = () => {
    const schoolPolicies = [
      { name: 'aceptoPago', label: 'ACEPTO pagar los primeros 5 días de cada mes.' },
      { name: 'aceptoMultas', label: 'ACEPTO la política sobre multas por retraso en las cuotas.' },
      { name: 'aceptoPagosParciales', label: 'ACEPTO que no hay pagos parciales exceptuando los casos establecidos en las políticas sobre emergencias y verano.' },
      { name: 'aceptoPagoIninterrumpido', label: 'ACEPTO realizar el pago mensual e ininterrumpido durante todo el año.' },
      { name: 'aceptoDerechoAdmision', label: 'ACEPTO que la escuela se reserva el derecho de admisión.' },
      { name: 'aceptoPoliticas', label: 'ACEPTO las políticas de Descargo de Responsabilidad y Uso de imagen.' },
    ];
    const docsRead = Number(termsRead) + Number(privacyRead);
    return (
      <div className="space-y-6">
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-lg">
          <p className="text-stone-500 text-sm">A continuación le presentaremos un resumen de algunas de las reglas relevantes contenidas en las políticas de la escuela suministradas vía WhatsApp. En el caso de no aceptar alguna de ellas, ponerse en contacto con el Sensei Encargado para aclarar cualquier inquietud, de lo contrario no podrá ser admitido en la escuela.</p>
          <p className="text-stone-500 text-sm mt-2 italic">El karate Do es un estudio de por vida, por lo que entendemos que debe existir buena comunicación entre los alumnos y los maestros.</p>
        </div>

        {/* 1. Reglas y políticas de la escuela */}
        <div ref={schoolPoliciesRef} className="space-y-4">
          <h3 className="text-base font-semibold text-brand-accent border-b pb-2">1. Reglas y políticas de la escuela</h3>
          {schoolPolicies.map(({ name, label }) => (
            <div key={name} className={`p-4 border rounded-lg transition ${formData[name as keyof FormData] ? 'border-green-300 bg-green-50' : errors[name as keyof FormData] ? 'border-red-300 bg-red-50' : 'border-stone-200'}`}>
              <label className="flex items-start cursor-pointer">
                <input type="checkbox" name={name} checked={!!formData[name as keyof FormData]} onChange={handleChange} className="mt-1 mr-3 h-5 w-5 shrink-0 text-red-600 focus:ring-red-500 rounded" />
                <span className="text-stone-500 font-medium">{label}</span>
              </label>
              {errors[name as Exclude<keyof FormData, 'hijos'>] && <p className="text-red-500 text-xs mt-2 ml-8">{errors[name as Exclude<keyof FormData, 'hijos'>]}</p>}
            </div>
          ))}
        </div>

        {/* Estado de lectura de documentos */}
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-stone-600">Lectura de documentos</p>
            <span className={`text-xs font-bold uppercase tracking-wider ${docsRead === 2 ? 'text-green-600' : 'text-amber-600'}`}>{docsRead} de 2 leídos</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { label: 'Términos y Condiciones', done: termsRead },
              { label: 'Política de Privacidad', done: privacyRead },
            ].map(({ label, done }) => (
              <span key={label} className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${done ? 'border-green-200 bg-green-50 text-green-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
                {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5 animate-bounce" />}
                {label}
              </span>
            ))}
          </div>
        </div>

        {/* 2. Términos y Condiciones */}
        <div ref={termsBlockRef} className="space-y-2">
          <h3 className="text-base font-semibold text-brand-accent border-b pb-2">2. Términos y Condiciones</h3>
          <LegalDocumentBlock
            indexLabel="Documento 1 de 2"
            read={termsRead}
            error={errors.aceptoTerminos}
            scrollRef={termsScrollRef}
            onScroll={handleDocumentScroll(setTermsRead)}
            name="aceptoTerminos"
            checked={formData.aceptoTerminos}
            label="He leído, entendido y ACEPTO los Términos y Condiciones Generales de la escuela."
            onChange={handleChange}
          >
            <TerminosLegales embedded />
          </LegalDocumentBlock>
        </div>

        {/* 3. Política de Privacidad y Protección de Datos */}
        <div ref={privacyBlockRef} className="space-y-2">
          <h3 className="text-base font-semibold text-brand-accent border-b pb-2">3. Política de Privacidad y Protección de Datos</h3>
          <LegalDocumentBlock
            indexLabel="Documento 2 de 2"
            read={privacyRead}
            error={errors.aceptoPrivacidad}
            scrollRef={privacyScrollRef}
            onScroll={handleDocumentScroll(setPrivacyRead)}
            name="aceptoPrivacidad"
            checked={formData.aceptoPrivacidad}
            label="He leído, entendido y ACEPTO la Política de Privacidad y Protección de Datos."
            onChange={handleChange}
          >
            <PrivacidadDeDatos embedded />
          </LegalDocumentBlock>
        </div>
      </div>
    );
  };

  // ===== RENDER PRINCIPAL =====
  return (
    <>
      {!showForm ? (
        <WelcomeScreen onStart={handleStart} onNavigateToHome={() => router.push('/')} />
      ) : (
        <div ref={formRef} className="min-h-screen bg-white py-8 px-4" style={{ backgroundImage: `url(${heroImageDesktop})`, backgroundSize: 'fixed', backgroundPosition: 'center' }}>
          <div className="absolute inset-x-0 top-0 -bottom-[2px] z-0 pointer-events-none bg-gradient-to-br from-stone-900/95 via-blue-950/50 to-blue-900 bg-opacity-80 backdrop-blur-md to-transparent" />
          <div className="max-w-3xl mx-auto z-10 relative">
            <div className="text-center mb-8">
              <h1 ref={titleRef} tabIndex={-1} className="text-3xl md:text-4xl font-bold text-white mb-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-accent rounded-md">
                Formulario de Inscripción
              </h1>
            </div>

            <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
              {/* Barra de progreso */}
              <div className="bg-white text-white p-6">
                <div className="flex items-center mt-4">
                  {activeSteps.map((activeStep, index) => (
                    <Fragment key={activeStep.key}>
                      <div className="flex items-center">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${safeStep > index + 1 ? 'bg-green-500 text-white' : safeStep === index + 1 ? 'bg-brand-accent text-white' : 'bg-stone-600 text-stone-300'}`}>
                          {safeStep > index + 1 ? '✓' : index + 1}
                        </div>
                        <span className={`ml-2 text-sm hidden sm:inline ${safeStep === index + 1 ? 'text-brand-accent' : 'text-gray-700'}`}>{activeStep.label}</span>
                      </div>
                      {index < activeSteps.length - 1 && <div className="flex-1 h-px mx-2 bg-brand-accent"></div>}
                    </Fragment>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSubmit} className="p-6 md:px-8">
                {currentStep?.key === 'datos' && renderStep1()}
                {currentStep?.key === 'habitos' && renderStepHabitos()}
                {currentStep?.key === 'compromiso' && renderStep2()}
                {currentStep?.key === 'politicas' && renderStep3()}

                <div className="flex justify-between mt-8 pt-6 border-t">
                  {submitError && (
                    <p className="text-red-600 text-sm font-medium text-center w-full mb-4" role="alert">{submitError}</p>
                  )}
                </div>
                <div className="flex justify-between mt-8 pt-6 border-t">
                  {safeStep > 1 ? (
                    <button type="button" onClick={handleBack} className="px-6 py-2 bg-stone-200 text-stone-700 rounded-lg hover:bg-stone-300 transition font-medium">← Anterior</button>
                  ) : (
                    <button type="button" onClick={() => setShowForm(false)} className="px-6 py-2 bg-stone-200 text-stone-700 rounded-lg hover:bg-stone-300 transition font-medium">← Volver</button>
                  )}
                  {currentStep?.key !== 'politicas' ? (
                    <button type="button" onClick={handleNext} className="px-2 py-2 text-white rounded-lg bg-brand-accent transition font-medium">Siguiente →</button>
                  ) : (
                    <button type="submit" disabled={isSubmitting} className="px-2 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium disabled:opacity-60 disabled:cursor-not-allowed">
                      {isSubmitting ? 'Enviando...' : 'Enviar Inscripción'}
                    </button>
                  )}
                </div>
              </form>
            </div>
            <p className="text-center text-white text-sm mt-6">* Indica que la pregunta es obligatoria</p>
          </div>
        </div>
      )}

      {isSuccess && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="inscripcion-exitosa-title">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 text-center space-y-6">
            <div className="w-20 h-20 bg-brand-accent/15 border border-brand-accent/30 rounded-full flex items-center justify-center mx-auto">
              <svg className="w-10 h-10 text-brand-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div className="space-y-2">
              <h2 id="inscripcion-exitosa-title" className="text-2xl font-bold text-gray-900 font-display">Gracias por Inscribirte</h2>
              <p className="text-sm text-gray-600">El Sensei te estará enviando una invitación a tu email. <span className="font-bold text-gray-800">Oss!</span></p>
            </div>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="w-full py-3.5 bg-brand-accent hover:bg-brand-accent-hover text-white font-bold rounded-xl text-sm transition-colors cursor-pointer"
            >
              Ir al Inicio
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default ToseiGusokuForm;