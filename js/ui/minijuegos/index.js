// Lista de minijuegos de ayuda de la interfaz. Para añadir uno: crear su módulo (contrato en ayudas.js), importarlo
// aquí y darlo de alta en js/sim/minijuegos.js (id y recompensa), que es lo que valida el servidor.
import lavaplatos from './lavaplatos.js';
import cocina from './cocina.js';
import camarero from './camarero.js';
import cliente from './cliente.js';
import suelo from './suelo.js';
import sarten from './sarten.js';
// Los cuatro propios del comercio (C6b): solo se ofrecen y se cobran en una tienda (js/sim/minijuegos.js).
import reponer from './reponer.js';
import escaner from './escaner.js';
import fruta from './fruta.js';
import carritos from './carritos.js';

export const MINIJUEGOS_UI = { lavaplatos, cocina, camarero, cliente, suelo, sarten, reponer, escaner, fruta, carritos };
export const IDS_MINIJUEGOS = Object.keys(MINIJUEGOS_UI);
