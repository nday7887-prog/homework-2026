import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface ReferenceFilePayload {
  name: string;
  mimeType: string;
  dataBase64?: string;
  textContent?: string;
}

interface GenerateWorksheetBody {
  docType?: string;
  subject?: string;
  topic?: string;
  difficulty?: string;
  counts?: string;
  customPrompt?: string;
  referenceMode?: 'exact' | 'similar';
  referenceFile?: ReferenceFilePayload | null;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '20mb' }));

  app.post('/api/generate-worksheet', async (req, res) => {
    try {
      const {
        docType = 'កិច្ចការផ្ទះ',
        subject = 'គណិតវិទ្យា',
        topic = '',
        difficulty = 'មធ្យម',
        counts = 'ពហុជ្រើសរើស ៤សំណួរ, ត្រូវ/ខុស ៣សំណួរ, បំពេញចន្លោះ ៣សំណួរ, លំហាត់ដោះស្រាយ ២សំណួរ',
        customPrompt = '',
        referenceMode = 'similar',
        referenceFile = null,
      } = (req.body || {}) as GenerateWorksheetBody;

      const ai = getGeminiClient();

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      let referenceInstruction = '';

      if (referenceFile) {
        if (referenceFile.dataBase64 && referenceFile.mimeType) {
          parts.push({
            inlineData: {
              mimeType: referenceFile.mimeType,
              data: referenceFile.dataBase64,
            },
          });
        }

        if (referenceFile.textContent) {
          referenceInstruction += `\n\nខ្លឹមសារឯកសារគំរូ ("${referenceFile.name}")៖\n"""\n${referenceFile.textContent.slice(0, 30000)}\n"""\n`;
        }

        if (referenceMode === 'exact') {
          referenceInstruction += `\nសេចក្តីណែនាំសំខាន់សម្រាប់ឯកសារ/រូបភាពគំរូ៖
សូមអានរូបភាព ឬឯកសារគំរូដែលបានភ្ជាប់មកជាមួយយ៉ាងលម្អិត រួចបង្កើតសំណួរ និងលំហាត់ឱ្យ **ដូចគ្នា** ទៅនឹងលំហាត់ក្នុងរូបភាព ឬឯកសារនោះ (រក្សាអត្ថន័យ លំដាប់សំណួរ ទម្រង់ជម្រើស និងរូបមន្តគណិតវិទ្យាឱ្យបានត្រឹមត្រូវ) ព្រមទាំងបន្ថែមអត្រាកំណែ/ការពន្យល់ចម្លើយឱ្យបានច្បាស់លាស់។`;
        } else {
          referenceInstruction += `\nសេចក្តីណែនាំសំខាន់សម្រាប់ឯកសារ/រូបភាពគំរូ៖
សូមអាន និងវិភាគរូបភាព ឬឯកសារគំរូដែលបានភ្ជាប់មកជាមួយ (ប្រធានបទ រចនាប័ទ្មសំណួរ ទម្រង់លំហាត់ និងកម្រិតលំបាក) រួចបង្កើតសំណួរ និងលំហាត់ **ថ្មីដែលស្រដៀងគ្នា** (ផ្លាស់ប្តូរលេខ តួអង្គ ឬប្រធានបទរង ប៉ុន្តែរក្សាទម្រង់ រចនាសម្ព័ន្ធ និងកម្រិតប្រហាក់ប្រហែលគ្នា) ព្រមទាំងផ្តល់ចម្លើយ និងដំណោះស្រាយគំរូ។`;
        }
      }

      const trimmedCustomPrompt = typeof customPrompt === 'string' ? customPrompt.trim().slice(0, 20000) : '';

      const promptText = trimmedCustomPrompt
        ? `${trimmedCustomPrompt}${referenceInstruction ? `\n${referenceInstruction}` : ''}

សេចក្តីបញ្ជាក់បន្ថែមសម្រាប់ប្រព័ន្ធ៖
- សូមអនុវត្តតាមការណែនាំក្នុង Prompt ខាងលើឱ្យបានពេញលេញ។
- ហាមដាក់ស្លាកកម្រិតលំបាក (ដូចជា [ងាយស្រួល], (កម្រិតមធ្យម), កម្រិត៖ ...) នៅមុខសំណួរ ឬលំហាត់ឡើយ។
- ឆ្លើយតបជា JSON តាម responseSchema ដែលបានកំណត់ប៉ុណ្ណោះ (ពិន្ទុសរុបនៃសំណួរទាំងអស់ = 10 និងសរសេររូបមន្តគណិតវិទ្យាក្នុងសញ្ញា $...$)។`
        : `សូមដើរតួជាគ្រូបង្រៀនជំនាញនៅប្រទេសកម្ពុជា ហើយបង្កើត "${docType}" ជាភាសាខ្មែរសម្រាប់មុខវិជ្ជា "${subject}"។
${topic ? `ប្រធានបទ៖ "${topic}"។` : ''}
កម្រិតលំបាក៖ ${difficulty}។
${referenceMode === 'exact' && referenceFile ? 'ចំនួន និងប្រភេទសំណួរ៖ យកតាមរូបភាព ឬឯកសារគំរូជាចម្បង។' : `ចំនួនសំណួរដែលត្រូវបង្កើត៖ ${counts}។`}
${referenceInstruction}

លក្ខខណ្ឌតម្រូវ៖
1. ពិន្ទុសរុបនៃសំណួរទាំងអស់បូកបញ្ចូលគ្នាត្រូវតែស្មើនឹង ១០ ពិន្ទុ (total = 10)។
2. ហាមដាក់ស្លាកកម្រិតលំបាក (ដូចជា [ងាយស្រួល], (កម្រិតមធ្យម), កម្រិត៖ លំបាក) នៅមុខសំណួរ ឬលំហាត់ឡើយ។
3. រូបមន្តគណិតវិទ្យា ឬរូបមន្តវិទ្យាសាស្ត្រ ត្រូវសរសេរជា LaTeX ក្នុងសញ្ញា $...$ ឧទាហរណ៍ $x^2 - 4x + 3 = 0$។
4. ប្រភេទសំណួរដែលអាចប្រើបាន៖
   - "mcq": សំណួរពហុជ្រើសរើស (ត្រូវមាន options ៤ ជម្រើស និង correctIndex ពី 0-3 និង answerExplanation)
   - "tf": សំណួរត្រូវ ឬ ខុស (ត្រូវមាន correctBool: true/false និង answerExplanation)
   - "blank": សំណួរបំពេញចន្លោះ (ប្រើចំណុច ......... ក្នុង prompt និងដាក់ចម្លើយក្នុង answerText)
   - "essay": សំណួរសរសេរ ឬ លំហាត់ដោះស្រាយ (ត្រូវមាន spaceStyle: "lines" ឬ "grid", spaceHeight: 4-6, និង answerText ជាដំណោះស្រាយលម្អិត)
   - "problem": ចំណោទតាមទម្រង់សាលាខ្មែរ (ប្រអប់ឆ្វេង «ធ្វើប្រមាណវិធី៖» + ប្រអប់ស្តាំ «របៀបឆ្លើយ៖» + បន្ទាត់ «ឆ្លើយថា៖ ... [ប្រអប់ចម្លើយ]»)។ ត្រូវមាន៖
     * spaceStyle: "lines" ឬ "grid", spaceHeight: 4-5
     * problemShowExample: false (ដាក់ true លុះត្រាតែជាឧទាហរណ៍បង្ហាញដំណោះស្រាយជានិច្ច)
     * problemSteps: បញ្ជីជំហានដោះស្រាយ [{ id, statement: "ឃ្លារក...", equation: "សមីការជួរដេក...", verticalTop: "លេខលើ", verticalOp: "+"|"-"|"×"|"÷"|"", verticalBottom: "លេខក្រោម", verticalResult: "លទ្ធផល" }]
     * problemAnswerPrefix: "ឃ្លាមុនប្រអប់ចម្លើយ..." (ឧ. "ម៉ាក់បូណាលក់អង្ករអស់")
     * problemAnswerValue: "ចម្លើយក្នុងប្រអប់..." (ឧ. "68គ.ក")
5. ឆ្លើយតបជា JSON តាម schema ដែលបានកំណត់ប៉ុណ្ណោះ។`;

      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction:
            'You are an expert Cambodian school teacher and curriculum author. Always produce accurate Khmer educational worksheets with valid LaTeX formulas and clean JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              meta: {
                type: Type.OBJECT,
                properties: {
                  docType: { type: Type.STRING },
                  schoolName: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  grade: { type: Type.STRING },
                  duration: { type: Type.STRING },
                  academicYear: { type: Type.STRING },
                  title: { type: Type.STRING },
                  instructions: { type: Type.STRING },
                  showNationalHeader: { type: Type.BOOLEAN },
                  showMinistryHeader: { type: Type.BOOLEAN },
                  showStudentBox: { type: Type.BOOLEAN },
                },
                required: ['docType', 'subject', 'title'],
              },
              sections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    questions: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          type: { type: Type.STRING },
                          points: { type: Type.NUMBER },
                          prompt: { type: Type.STRING },
                          options: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                          },
                          correctIndex: { type: Type.INTEGER },
                          correctBool: { type: Type.BOOLEAN },
                          answerExplanation: { type: Type.STRING },
                          answerText: { type: Type.STRING },
                          spaceStyle: { type: Type.STRING },
                          spaceHeight: { type: Type.INTEGER },
                          problemShowExample: { type: Type.BOOLEAN },
                          problemAnswerPrefix: { type: Type.STRING },
                          problemAnswerValue: { type: Type.STRING },
                          problemSteps: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                id: { type: Type.STRING },
                                statement: { type: Type.STRING },
                                equation: { type: Type.STRING },
                                verticalTop: { type: Type.STRING },
                                verticalOp: { type: Type.STRING },
                                verticalBottom: { type: Type.STRING },
                                verticalResult: { type: Type.STRING },
                              },
                            },
                          },
                        },
                        required: ['id', 'type', 'points', 'prompt'],
                      },
                    },
                  },
                  required: ['id', 'title', 'questions'],
                },
              },
            },
            required: ['meta', 'sections'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      if (!rawJson) {
        res.status(502).json({
          error: 'AI មិនបានបញ្ជូនទិន្នន័យត្រឡប់មកវិញទេ។ សូមព្យាយាមម្តងទៀត។',
        });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({ worksheet: parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Gemini generate-worksheet error:', message);

      if (message === 'MISSING_GEMINI_API_KEY') {
        res.status(500).json({
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅក្នុងប្រព័ន្ធទេ។ សូមពិនិត្យ Settings > Secrets ឬប្រើប៊ូតុង «ចម្លង Prompt» ជំនួសវិញ។',
        });
        return;
      }

      res.status(500).json({
        error: `មានបញ្ហាក្នុងការហៅ AI៖ ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`import "/node_modules/vite/dist/client/env.mjs";
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== "undefined") {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
