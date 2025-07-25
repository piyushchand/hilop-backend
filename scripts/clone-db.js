const { MongoClient } = require('mongodb');

const uri = 'mongodb+srv://Hilop:Hilop%40123@cluster1.0n7p8bx.mongodb.net/';
const originalDb = 'hilop';
const newDb = 'hilop-test';

async function duplicateDatabase() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    const source = client.db(originalDb);
    const target = client.db(newDb);

    const collections = await source.listCollections().toArray();

    for (let col of collections) {
      const docs = await source.collection(col.name).find().toArray();
      if (docs.length > 0) {
        await target.collection(col.name).insertMany(docs);
        console.log(`Copied ${docs.length} documents from ${col.name}`);
      }
    }

    console.log('Database copied successfully');
  } finally {
    await client.close();
  }
}

duplicateDatabase();
