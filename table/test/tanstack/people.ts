// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// Test people without the faker package. The numbers only have to differ.
const statuses = ['relationship', 'complicated', 'single']
const person = (i: number) => ({
  id: `person-${i * 7 + 3}`,
  firstName: `First ${i}`,
  lastName: `Last ${(i * 5) % 11}`,
  age: (i * 13) % 40,
  visits: (i * 377) % 1000,
  progress: (i * 31) % 100,
  status: statuses[i % 3],
})
export const makePeople = (count: number): Array<any> => Array.from({ length: count }, (_, i) => person(i))
export const makeColumns = (people: Array<object>) => Object.keys(people[0] ?? {}).map((key) => ({ accessorKey: key, id: key }))
