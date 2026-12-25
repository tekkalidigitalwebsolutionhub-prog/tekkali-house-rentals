require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./config/db');
const apiRoutes = require('./routes/api');

const app = express();

app.use(helmet({
  contentSecurityPolicy: false,
  referrerPolicy: {
    policy: "strict-origin-when-cross-origin"
  }
}));
app.disable('x-powered-by');
// Render reverse proxy: opt in with TRUST_PROXY=1 if exactly one trusted proxy.
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Redirect .html URLs to clean URLs (MUST be before express.static)
app.use((req, res, next) => {
  if (req.method === 'GET') {
    if (req.path === '/index.html') {
      return res.redirect(301, '/');
    }
    if (['/post-property.html','/trust.html','/policy.html','/admin.html','/account.html'].includes(req.path)) {
      const cleanPath = req.path.slice(0, -5);
      return res.redirect(301, cleanPath || '/');
    }
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (/\.(css|js|png|jpg|jpeg|webp|svg|woff2)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    } else {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));

// Clean URL routes (without .html)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/post-property', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'post-property.html'));
});

app.get('/trust', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'trust.html'));
});

app.get('/policy', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'policy.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/account', (req, res) => res.sendFile(path.join(__dirname, 'public', 'account.html')));
app.use('/api/rental',require('./routes/rentalOS'));
app.use('/api', apiRoutes);
for(const page of ['rental','operations','staff','explore','panorama'])app.get('/'+page,(req,res)=>res.sendFile(path.join(__dirname,'public',page+'.html')));
app.get('/p/:id',(req,res)=>{
 if(!/^[0-9a-f]{24}$/i.test(req.params.id))return res.status(404).send('Property not found');
 res.redirect('/?propertyId='+req.params.id);
});
app.get('/qr/:id.svg',(req,res)=>{
 if(!/^[0-9a-f]{24}$/i.test(req.params.id))return res.sendStatus(404);
 const {qrSvg}=require('./config/qr');
 const base=process.env.PUBLIC_BASE_URL||'https://rentals.tekkalidigitalhub.in';
 try{res.type('image/svg+xml').send(qrSvg(new URL('/p/'+req.params.id,base).href));}catch(e){res.sendStatus(400)}
});


app.use((err, req, res, next) => {
  console.error('Server Error:', err.message);
  const clientError = err.name === 'ValidationError' || err.name === 'CastError' || err.name === 'MulterError';
  res.status(clientError ? 400 : 500).json({ success: false, message: clientError ? 'Invalid data or upload limits exceeded.' : 'Internal server error. Please contact support.' });
});

const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Tekkali House Rentals running on http://localhost:${PORT}`);
  });
});
