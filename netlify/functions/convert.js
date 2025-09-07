/**
 * Netlify Function: CloudConvert proxy for .doc <-> .docx
 * Body: { direction: 'doc-to-docx'|'docx-to-doc', filename: string, data: base64 }
 */
export async function handler(event) {
  try {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    const apiKey = process.env.CLOUDCONVERT_API_KEY;
    if (!apiKey) return { statusCode: 500, body: 'Missing CLOUDCONVERT_API_KEY env var' };
    const { direction, filename, data } = JSON.parse(event.body || '{}');
    if (!direction || !filename || !data) return { statusCode: 400, body: 'Missing direction|filename|data' };
    const output_format = direction === 'doc-to-docx' ? 'docx' : direction === 'docx-to-doc' ? 'doc' : null;
    if (!output_format) return { statusCode: 400, body: 'Invalid direction' };

    const buffer = Buffer.from(data, 'base64');

    const jobResp = await fetch('https://api.cloudconvert.com/v2/jobs', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tasks: {
          'import-1': { operation: 'import/upload' },
          'convert-1': { operation: 'convert', input: 'import-1', output_format },
          'export-1': { operation: 'export/url', input: 'convert-1' }
        }
      })
    });
    if (!jobResp.ok) return { statusCode: 502, body: `Failed to create job: ${await jobResp.text()}` };
    const job = await jobResp.json();
    const importTask = job?.data?.tasks?.find?.(t => t.name === 'import-1') || job?.data?.tasks?.find?.(t => t.operation === 'import/upload');
    const jobId = job?.data?.id;
    if (!importTask?.result?.form?.url) return { statusCode: 502, body: 'Import task not available' };

    const formUrl = importTask.result.form.url;
    const params = importTask.result.form.parameters || {};
    const fd = new FormData();
    for (const [k,v] of Object.entries(params)) fd.append(k, v);
    fd.append('file', new Blob([buffer], { type: 'application/octet-stream' }), filename);
    const uploadResp = await fetch(formUrl, { method: 'POST', body: fd });
    if (!uploadResp.ok) return { statusCode: 502, body: `Upload failed: ${await uploadResp.text()}` };

    async function getJob() {
      const r = await fetch(`https://api.cloudconvert.com/v2/jobs/${jobId}?include=tasks`, {
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (!r.ok) throw new Error('Polling failed');
      return await r.json();
    }
    const start = Date.now();
    let fileUrl = null;
    while (Date.now() - start < 120000) {
      const j = await getJob();
      const tasks = j?.data?.tasks || [];
      const exportTask = tasks.find(t => t.name === 'export-1' || t.operation === 'export/url');
      if (exportTask?.status === 'finished' && exportTask?.result?.files?.length) {
        fileUrl = exportTask.result.files[0].url;
        break;
      }
      await new Promise(r => setTimeout(r, 1500));
    }
    if (!fileUrl) return { statusCode: 504, body: 'Conversion timed out' };

    const fileResp = await fetch(fileUrl);
    if (!fileResp.ok) return { statusCode: 502, body: 'Failed to fetch converted file' };
    const arrayBuf = await fileResp.arrayBuffer();
    const outBase64 = Buffer.from(arrayBuf).toString('base64');
    const outName = filename.replace(/\.(docx|doc)$/i, '') + (output_format === 'docx' ? '.docx' : '.doc');
    const contentType = output_format === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/msword';

    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: outName, contentType, data: outBase64 }) };
  } catch (e) {
    return { statusCode: 500, body: `Server error: ${e.message}` };
  }
}
