require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs');
const { parse } = require('csv-parse/sync');  // ✅ corrección aquí
const { v4: uuidv4 } = require('uuid');
const nodemailer = require('nodemailer');

const PORT = process.env.PORT || 8080;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const FROM_EMAIL = process.env.FROM_EMAIL;

const app = express();
app.use(bodyParser.json());

// Load KB (products)
const csv = fs.readFileSync('./products_ficha.csv');
const records = parse(csv, { columns: true, skip_empty_lines: true });
const products = {};
records.forEach(r => { products[r.product_id] = r; });

// Simple NLU rules
function detectIntent(text) {
  const t = text.toLowerCase();
  if (/hola|buenos días|buenas|buenas tardes|buenas noches/.test(t)) return { intent: 'saludo' };
  if (/gracias|chao|adiós|nos vemos/.test(t)) return { intent: 'despedida' };
  if (/alergi|intoleran|urticaria|hinchaz|dificultad para respirar|reacción/.test(t)) return { intent: 'sintoma_riesgo' };
  if (/nutricion|bajar|perder peso|ganar masa|masa muscular|plan de comidas/.test(t)) return { intent: 'recomendacion_objetivo' };
  if (/ingredientes|ingrediente|alergeno|alérgeno|contiene/.test(t)) return { intent: 'preguntar_producto' };
  if (/quiero hablar con|hablar con nutricionista|asesor|humano|experto/.test(t)) return { intent: 'solicitar_experto' };
  if (/calorias|kcal|porcion|porción|proteinas|sodio|azucar/.test(t)) return { intent: 'info_nutricional' };
  return { intent: 'fallback' };
}

function findProductByName(text) {
  const t = text.toLowerCase();
  for (const id in products) {
    const p = products[id];
    if (p.name.toLowerCase().includes(t) || p.product_id === t) return p;
  }
  return null;
}

app.get('/', (req, res) => res.send('Nutribot MVP running'));

app.post('/webhook', async (req, res) => {
  try {
    const user = req.body.user || { id: 'anon' };
    const text = req.body.text || '';
    const nlu = detectIntent(text);
    let reply = '';

    switch (nlu.intent) {
      case 'saludo':
        reply = 'Hola 👋 Soy NutriBot. ¿En qué te puedo ayudar hoy?';
        break;
      case 'despedida':
        reply = '¡Hasta luego!';
        break;
      case 'preguntar_producto': {
        const p = findProductByName(text);
        if (!p) { reply = 'No encontré el producto exacto.'; break; }
        reply = `Producto: ${p.name}\nIngredientes: ${p.ingredientes}\nAlérgenos: ${p.alergenos}\nPorción: ${p.porcion_g} g - ${p.calorias} kcal`;
        break;
      }
      case 'info_nutricional': {
        const p = findProductByName(text);
        if (!p) { reply = 'Dime el nombre del producto.'; break; }
        reply = `Info nutricional (${p.porcion_g} g): ${p.calorias} kcal, Grasas ${p.grasas} g, Azúcares ${p.azucares} g, Sodio ${p.sodio} mg, Proteínas ${p.proteinas} g.`;
        break;
      }
      case 'recomendacion_objetivo':
        reply = 'Puedo darte ideas generales para tu objetivo. ¿Tienes alguna condición médica o alergia?';
        break;
      case 'sintoma_riesgo':
        reply = '⚠️ Si tienes dificultad para respirar o hinchazón, llama a emergencias.';
        break;
      case 'solicitar_experto':
        reply = 'Voy a pasar tu consulta a un especialista. Te contactarán pronto.';
        break;
      default:
        reply = 'Lo siento, no entendí. ¿Puedes reformular?';
    }

    res.json({ ok: true, intent: nlu.intent, reply });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.listen(PORT, () => console.log(`Nutribot listening on ${PORT}`));