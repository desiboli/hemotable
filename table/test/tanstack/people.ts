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
/** The three people that TanStack's own tests of the filters use. */
export const threePeople = [
  { id: '1', firstName: 'John', lastName: 'Doe', age: 30, visits: 100, progress: 50, status: 'relationship' },
  { id: '2', firstName: 'Jane', lastName: 'Smith', age: 25, visits: 200, progress: 75, status: 'complicated' },
  { id: '3', firstName: 'Alice', lastName: 'Johnson', age: 35, visits: 150, progress: 60, status: 'single' },
]
