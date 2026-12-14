import { ChangeDetectorRef, Component, ElementRef, HostListener, inject, OnInit, ChangeDetectionStrategy, ViewChild } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import {
  Platform,
  IonGrid,
  IonRow,
  IonCol,
  IonItem,
  IonDatetimeButton,
  IonModal,
  IonContent,
  IonDatetime,
  IonList,
  IonRadioGroup,
  IonRadio,
  IonLabel,
  IonButton,
} from '@ionic/angular/standalone';
import { FormControl, FormsModule } from '@angular/forms';
import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { MatTimepickerModule, MatTimepicker } from '@angular/material/timepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { Subject, takeUntil } from 'rxjs';
import { TranslateModule } from '@ngx-translate/core';
import { TravelService } from '../../../../../core/travel-services/travel.service';
import { VehiculosServicesService } from '../../../../../core/vehiculos-services/vehiculos-services.service';
import { TablaVehiculosComponent } from 'src/app/components/tabla-vehiculos/vista-tabla-vehiculos/tabla-vehiculos.component';
import { UserServicesService } from 'src/app/core/user-services/user-services.service';
import { SelectorGeneralComponent } from 'src/app/components/selector-general/selector-general.component';

registerLocaleData(localeEs);

@Component({
  selector: 'app-primer-paso',
  standalone: true,
  imports: [
    IonButton,
    IonLabel,
    IonRadio,
    IonRadioGroup,
    IonList,
    IonDatetime,
    IonContent,
    IonModal,
    IonDatetimeButton,
    IonItem,
    IonCol,
    IonRow,
    IonGrid,
    MatCardModule,
    MatDatepickerModule,
    FormsModule,
    MatTimepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    TranslateModule,
    TablaVehiculosComponent,
    SelectorGeneralComponent,
  ],
  providers: [
    { provide: LOCALE_ID, useValue: 'es-ES' },
    { provide: MAT_DATE_LOCALE, useValue: 'es-ES' },
  ],
  templateUrl: './primer-paso.component.html',
  changeDetection: ChangeDetectionStrategy.Default,
  styleUrls: ['./primer-paso.component.scss'],
})
export class PrimerPasoComponent implements OnInit {
  @ViewChild('timeModal') timeModal?: IonModal;
  @ViewChild('inlineTimePicker') inlineTimePicker?: IonDatetime;
  @ViewChild('minutesPicker') minutesPicker?: MatTimepicker<Date>;
  userData: any = { usuario: { vehiculos: [] } };
  isOpen: boolean = false;

  private destroy$ = new Subject<void>();
  private readonly _adapter = inject<DateAdapter<unknown, unknown>>(DateAdapter);
  fecha_seleccionada: string | null = null;
  hora_seleccionada: Date | null = null;
  horaMinimaPermitida: Date | null = null;
  mostrarSelectorHora: boolean = false;
  private horaPreviaEdicion: Date | null = null;
  private invalidDatePrevia: boolean = false;

  origen: string = '';
  destino: string = '';
  viajeros: string = '';
  hora_salida: string = '';
  plazas: string = '';
  cocheSeleccionado: any = null;
  horaAlarma = new FormControl('07:00 AM');

  isDesktop: boolean = true;
  invalid_date: boolean = false;
  reservaAutomatica: boolean = false;
  hoy: string = new Date().toISOString();

  toggleDropdown() {
    this.isOpen = !this.isOpen;
  }

  selectOption(valor: string) {
    this.plazas = valor;
    this.isOpen = false;
    this.guardaDatosDelViajeEnServicio('plazas', valor);
  }

  opcionesPlazas = [
    { id: '1', descripcion: '1' },
    { id: '2', descripcion: '2' },
    { id: '3', descripcion: '3' },
    { id: '4', descripcion: '4' },
  ];

  @HostListener('document:click', ['$event'])
  closeDropdown(event: Event) {
    if (!this.elementRef.nativeElement.contains(event.target)) {
      this.isOpen = false;
    }
  }

  mostrarSelectorVehiculo: boolean = false;

  constructor(
    private travelService: TravelService,
    private platform: Platform,
    private vehiculosServicesService: VehiculosServicesService,
    private elementRef: ElementRef,
    private userService: UserServicesService,
    private cdr: ChangeDetectorRef
  ) {
    this._adapter.setLocale('es-ES');
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: any) {
    this.checkScreenSize();
  }

  ngOnInit() {
    const datosUsuarioLocal = JSON.parse(localStorage.getItem('userData') || '{}');
    if (datosUsuarioLocal) {
      this.userData = datosUsuarioLocal;
    }

    this.checkScreenSize();
    this.obtenerVehiculos();

    const viajeData = this.travelService.getViajeData() || {};

    if (viajeData.fecha_salida) {
      this.fecha_seleccionada = viajeData.fecha_salida;
    } else {
      this.fecha_seleccionada = new Date().toISOString();
      this.guardaDatosDelViajeEnServicio('fecha_salida', this.fecha_seleccionada);
    }

    this.calcularHoraMinima();

    if (viajeData.hora_salida && typeof viajeData.hora_salida === 'string' && viajeData.hora_salida.includes(':')) {
      const [horas, minutos] = viajeData.hora_salida.split(':');
      const hDate = new Date();
      hDate.setHours(Number(horas), Number(minutos), 0, 0);
      this.hora_seleccionada = hDate;
    } else {
      const horaBase = new Date();
      horaBase.setTime(horaBase.getTime() + 60 * 60 * 1000);
      this.hora_seleccionada = horaBase;

      const horasStr = String(horaBase.getHours()).padStart(2, '0');
      const minutosStr = String(horaBase.getMinutes()).padStart(2, '0');
      this.guardaDatosDelViajeEnServicio('hora_salida', `${horasStr}:${minutosStr}`);
    }

    if (viajeData.plazas) {
      this.plazas = viajeData.plazas;
    }

    this.reservaAutomatica = viajeData.reserva_automatica ?? false;
    this.cocheSeleccionado = viajeData.coche || null;

this.travelService.viajeData$.pipe(takeUntil(this.destroy$)).subscribe((viajeActualizado) => {
  if (viajeActualizado) {
    if (viajeActualizado.plazas !== undefined && viajeActualizado.plazas !== this.plazas) {
      this.plazas = viajeActualizado.plazas;
    }

    if (viajeActualizado.fecha_salida && viajeActualizado.fecha_salida !== this.fecha_seleccionada) {
      this.fecha_seleccionada = viajeActualizado.fecha_salida;
      this.calcularHoraMinima();
    }

    if (
      viajeActualizado.hora_salida &&
      typeof viajeActualizado.hora_salida === 'string' &&
      viajeActualizado.hora_salida.includes(':') &&
      !this.mostrarSelectorHora
    ) {
      const [horasStr, minutosStr] = viajeActualizado.hora_salida.split(':');
      const horas = Number(horasStr);
      const minutos = Number(minutosStr);

      const horaActualStr = this.hora_seleccionada
        ? `${String(this.hora_seleccionada.getHours()).padStart(2, '0')}:${String(this.hora_seleccionada.getMinutes()).padStart(2, '0')}`
        : '';

      if (!isNaN(horas) && !isNaN(minutos) && viajeActualizado.hora_salida !== horaActualStr) {
        const nuevaHora = new Date();
        nuevaHora.setHours(horas, minutos, 0, 0);
        this.hora_seleccionada = nuevaHora;
        this.invalid_date = !this.validarHoraContraFechaActual(horas, minutos);
      }
    }

    if (viajeActualizado.coche !== undefined) {
      this.cocheSeleccionado = viajeActualizado.coche;
    }

    this.cdr.detectChanges();
  }
});
  }

  ionViewWillEnter() {
    this.cargarDatosUsuarioActuales();
  }

  toggleSelectorHora() {
    this.mostrarSelectorHora = !this.mostrarSelectorHora;
    this.cdr.detectChanges();
  }

abrirEdicionHora() {
  this.horaPreviaEdicion = this.hora_seleccionada
    ? new Date(this.hora_seleccionada.getTime())
    : null;
  this.invalidDatePrevia = this.invalid_date;
  this.mostrarSelectorHora = true;
  this.cdr.detectChanges();

  if (this.isDesktop) {
    setTimeout(() => {
      this.minutesPicker?.open();
    }, 0);
  }
}

  confirmarEdicionHora() {
    if (!this.isDesktop && this.inlineTimePicker?.value) {
      this.onTimeChange(this.inlineTimePicker.value);
    } else if (this.hora_seleccionada) {
      this.onTimeChange(this.hora_seleccionada);
    }

    this.horaPreviaEdicion = null;
    this.mostrarSelectorHora = false;
    this.cdr.detectChanges();
  }

  cancelarEdicionHora() {
    this.hora_seleccionada = this.horaPreviaEdicion ? new Date(this.horaPreviaEdicion.getTime()) : null;
    this.invalid_date = this.invalidDatePrevia;

    if (this.hora_seleccionada && !isNaN(this.hora_seleccionada.getTime())) {
      const hh = String(this.hora_seleccionada.getHours()).padStart(2, '0');
      const mm = String(this.hora_seleccionada.getMinutes()).padStart(2, '0');
      this.guardaDatosDelViajeEnServicio('hora_salida', `${hh}:${mm}`);
    } else {
      this.guardaDatosDelViajeEnServicio('hora_salida', '');
    }

    this.horaPreviaEdicion = null;
    this.mostrarSelectorHora = false;
    this.cdr.detectChanges();
  }

  cargarDatosUsuarioActuales() {
    this.userService.usuario$.subscribe((usuario) => {
      if (usuario) {
        this.userData = { usuario: usuario };

        if (this.cocheSeleccionado) {
          const existe = usuario.vehiculos?.some((v: any) => v.id === this.cocheSeleccionado.id);
          if (!existe) {
            this.cocheSeleccionado = null;
          }
        }

        this.cdr.detectChanges();
      }
    });
  }

  sumarUnDiaAFecha(fechaDATE: string): string {
    if (!fechaDATE) {
      return '';
    }
    const fechaOriginal = new Date(fechaDATE);
    const fechaMasUnDia = new Date(fechaOriginal.getTime() + 86400000);
    return (this.fecha_seleccionada = fechaMasUnDia.toISOString().split('T')[0]);
  }

  calcularHoraMinima() {
    if (!this.fecha_seleccionada) {
      this.horaMinimaPermitida = null;
      return;
    }

    const fechaViaje = new Date(this.fecha_seleccionada).toDateString();
    const fechaHoy = new Date().toDateString();

    if (fechaViaje === fechaHoy) {
      const ahora = new Date();
      this.horaMinimaPermitida = new Date(ahora.getTime() + 60 * 60 * 1000);
    } else {
      this.horaMinimaPermitida = null;
    }
  }

  filtroHora = (time: Date | null): boolean => {
    if (!time) return true;

    if (!this.fecha_seleccionada) return true;
    const fechaViaje = new Date(this.fecha_seleccionada).toDateString();
    const fechaHoy = new Date().toDateString();
    if (fechaViaje !== fechaHoy) return true;

    const ahora = new Date();
    const limiteMinimo = new Date(ahora.getTime() + 60 * 60 * 1000);

    const horaCelda = new Date();
    horaCelda.setHours(time.getHours(), time.getMinutes(), 0, 0);

    return horaCelda >= limiteMinimo;
  };

  obtenerVehiculos() {
    const data = localStorage.getItem('userData');
    if (!data) return;

    const usuarioLocal = JSON.parse(data);
    const id = usuarioLocal.usuario?.id;

    if (id) {
      this.vehiculosServicesService.obtenerVehiculosUsuario(id).subscribe({
        next: (resultado) => {
          if (resultado && resultado.vehiculos && resultado.vehiculos.length > 0) {
            this.userData.usuario.vehiculos = [...resultado.vehiculos];

            if (!this.cocheSeleccionado) {
              this.cocheSeleccionado = resultado.vehiculos[0];
              this.guardaDatosDelViajeEnServicio('coche', this.cocheSeleccionado);
            }
          }
          usuarioLocal.usuario.vehiculos = resultado.vehiculos;
          localStorage.setItem('userData', JSON.stringify(usuarioLocal));
        },
        error: (err) => console.error('Error cargando vehículos:', err),
      });
    }
  }

  guardaDatosDelViajeEnServicio(clave: string, valor: any) {
    const currentViajeData = this.travelService.getViajeData() || {};
    const viajeData = {
      ...currentViajeData,
      [clave]: valor,
    };
    this.travelService.setViajeData(viajeData);
  }

  getFormattedDate(): string {
    if (this.fecha_seleccionada) {
      const date = new Date(this.fecha_seleccionada);
      return date.toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
    }
    return 'Ninguna fecha seleccionada.';
  }

  getTime(): string {
    if (!this.hora_seleccionada || isNaN(new Date(this.hora_seleccionada).getTime())) {
      return 'Ninguna hora seleccionada.';
    }
    const fecha = new Date(this.hora_seleccionada);
    return fecha.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  onDateChange(event: any) {
    if (event && event.detail && event.detail.value) {
      this.fecha_seleccionada = event.detail.value;
    } else if (typeof event === 'string') {
      this.fecha_seleccionada = event;
    } else if (event instanceof Date) {
      this.fecha_seleccionada = event.toISOString();
    }

    this.guardaDatosDelViajeEnServicio('fecha_salida', this.fecha_seleccionada);
    this.calcularHoraMinima();

    this.establecerHoraSegunFecha();

    this.cdr.detectChanges();
  }

  onTimeChange(event: any) {
    const parsed = this.parsearHora(event);

    if (!parsed) {
      this.invalid_date = true;
      this.guardaDatosDelViajeEnServicio('hora_salida', '');
      this.cdr.detectChanges();
      return;
    }

    const { horas, minutos } = parsed;
    const esValida = this.validarHoraContraFechaActual(horas, minutos);

    if (!esValida) {
      this.invalid_date = true;
      this.guardaDatosDelViajeEnServicio('hora_salida', '');
      this.cdr.detectChanges();
      return;
    }

    this.invalid_date = false;
    const nuevaHoraDate = new Date();
    nuevaHoraDate.setHours(horas, minutos, 0, 0);
    this.hora_seleccionada = nuevaHoraDate;

    const horaFormateada = `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;
    this.guardaDatosDelViajeEnServicio('hora_salida', horaFormateada);
    this.cdr.detectChanges();
  }

  establecerHoraSegunFecha() {
    if (!this.fecha_seleccionada) return;

    let horaBase: Date;

    if (this.esMismaFechaQueHoy(this.fecha_seleccionada)) {
      horaBase = this.obtenerHoraActualMasUnaHora();
    } else {
      horaBase = new Date();
      horaBase.setHours(8, 0, 0, 0);
    }

    this.hora_seleccionada = horaBase;
    this.invalid_date = false;
    this.calcularHoraMinima();

    const horasStr = String(horaBase.getHours()).padStart(2, '0');
    const minutosStr = String(horaBase.getMinutes()).padStart(2, '0');
    const nuevoFormato = `${horasStr}:${minutosStr}`;

    this.guardaDatosDelViajeEnServicio('hora_salida', nuevoFormato);
  }

  private validarHoraSeleccionadaConContexto() {
    if (!this.hora_seleccionada) {
      this.invalid_date = false;
      return;
    }

    const fechaHora = new Date(this.hora_seleccionada);
    if (isNaN(fechaHora.getTime())) {
      this.invalid_date = true;
      this.hora_seleccionada = null;
      this.guardaDatosDelViajeEnServicio('hora_salida', '');
      return;
    }

    const horas = fechaHora.getHours();
    const minutos = fechaHora.getMinutes();

    if (!this.validarHoraContraFechaActual(horas, minutos)) {
      this.invalid_date = true;
      this.hora_seleccionada = null;
      this.guardaDatosDelViajeEnServicio('hora_salida', '');
    } else {
      this.invalid_date = false;
      const horasStr = String(horas).padStart(2, '0');
      const minutosStr = String(minutos).padStart(2, '0');
      const horaFormateada = `${horasStr}:${minutosStr}`;
      this.guardaDatosDelViajeEnServicio('hora_salida', horaFormateada);
    }
  }

  seleccionarCoche(coche: any) {
    this.cocheSeleccionado = coche;
    this.guardaDatosDelViajeEnServicio('coche', coche);
  }

  checkScreenSize() {
    const anchoActual = window.innerWidth;
    this.isDesktop = this.platform.is('desktop') || anchoActual > 768;
  }

  seleccionarTipoReserva(esAutomatica: boolean) {
    this.reservaAutomatica = esAutomatica;
    this.guardaDatosDelViajeEnServicio('reserva_automatica', esAutomatica);
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  cargarUsuarioYVehiculos() {
    const usuarioLocal = JSON.parse(localStorage.getItem('userData') || '{}');

    if (usuarioLocal?.usuario?.id) {
      this.userService.obtenerUsuarioPorID(usuarioLocal.usuario.id).subscribe((usuarioActualizado) => {
        this.userData = usuarioActualizado;
        localStorage.setItem('userData', JSON.stringify(this.userData));

        if (this.cocheSeleccionado && !this.userData.usuario.vehiculos.some((v: any) => v.id === this.cocheSeleccionado.id)) {
          this.cocheSeleccionado = null;
          this.guardaDatosDelViajeEnServicio('coche', null);
        } else if (!this.cocheSeleccionado && this.userData.usuario.vehiculos.length > 0) {
          this.cocheSeleccionado = this.userData.usuario.vehiculos[0];
          this.guardaDatosDelViajeEnServicio('coche', this.cocheSeleccionado);
        }
      });
    }
  }

  botonAnadirVehiculo() {
    this.mostrarSelectorVehiculo = !this.mostrarSelectorVehiculo;
  }

  /**
   * Captura la selección de plazas del selector general.
   */
  seleccionarPlazas(opcion: any) {
    let nuevaPlaza = '';

    if (opcion !== null && opcion !== undefined) {
      if (typeof opcion === 'object') {
        nuevaPlaza = opcion?.valor ?? opcion?.descripcion ?? opcion.id ?? String(opcion);
      } else {
        nuevaPlaza = String(opcion);
      }
    }

    this.plazas = nuevaPlaza;

    const currentViajeData = this.travelService.getViajeData() || {};
    const viajeData = {
      ...currentViajeData,
      plazas: nuevaPlaza,
    };

    this.travelService.setViajeData(viajeData);
    this.cdr.detectChanges();
  }

  private obtenerHoraActualMasUnaHora(): Date {
    const ahora = new Date();
    return new Date(ahora.getTime() + 60 * 60 * 1000);
  }

  private parsearHora(event: any): { horas: number; minutos: number } | null {
    const raw = event?.detail?.value ?? event?.value ?? event;
    if (!raw) return null;

    if (raw instanceof Date) {
      if (isNaN(raw.getTime())) return null;
      return { horas: raw.getHours(), minutos: raw.getMinutes() };
    }

    if (typeof raw === 'string') {
      const texto = raw.trim();

      const match24 = texto.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
      if (match24) {
        const horas = Number(match24[1]);
        const minutos = Number(match24[2]);
        if (horas >= 0 && horas <= 23 && minutos >= 0 && minutos <= 59) {
          return { horas, minutos };
        }
        return null;
      }
      const match12 = texto.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
      if (match12) {
        let horas = Number(match12[1]);
        const minutos = Number(match12[2]);
        const periodo = match12[3].toUpperCase();
        if (periodo === 'PM' && horas < 12) horas += 12;
        if (periodo === 'AM' && horas === 12) horas = 0;
        if (horas >= 0 && horas <= 23 && minutos >= 0 && minutos <= 59) {
          return { horas, minutos };
        }
        return null;
      }

      const fechaIso = new Date(texto);
      if (!isNaN(fechaIso.getTime())) {
        return { horas: fechaIso.getHours(), minutos: fechaIso.getMinutes() };
      }
    }

    return null;
  }

  abrirSelectorHora() {
    this.timeModal?.present();
  }

  get horaIsoParaDatetime(): string {
    const fechaBase = this.fecha_seleccionada ? new Date(this.fecha_seleccionada) : new Date();

    const horaRef =
      this.hora_seleccionada && !isNaN(new Date(this.hora_seleccionada).getTime())
        ? new Date(this.hora_seleccionada)
        : new Date(Date.now() + 60 * 60 * 1000);

    const yyyy = fechaBase.getFullYear();
    const mm = String(fechaBase.getMonth() + 1).padStart(2, '0');
    const dd = String(fechaBase.getDate()).padStart(2, '0');
    const hh = String(horaRef.getHours()).padStart(2, '0');
    const min = String(horaRef.getMinutes()).padStart(2, '0');

    return `${yyyy}-${mm}-${dd}T${hh}:${min}:00`;
  }

  private esMismaFechaQueHoy(fechaStr: string | null): boolean {
    if (!fechaStr) return false;
    const fechaViaje = new Date(fechaStr);
    if (isNaN(fechaViaje.getTime())) return false;

    const hoy = new Date();
    return (
      fechaViaje.getFullYear() === hoy.getFullYear() && fechaViaje.getMonth() === hoy.getMonth() && fechaViaje.getDate() === hoy.getDate()
    );
  }

  private validarHoraContraFechaActual(horas: number, minutos: number): boolean {
    if (!this.esMismaFechaQueHoy(this.fecha_seleccionada)) {
      return true;
    }

    const ahora = new Date();
    const limiteMinimo = new Date(ahora.getTime() + 60 * 60 * 1000);

    const horaPropuesta = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), horas, minutos, 0, 0);

    return horaPropuesta >= limiteMinimo;
  }
}
