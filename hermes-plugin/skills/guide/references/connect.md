# Connecting a service

Somebody names a service, such as their accounting, their shop or their bank, and wants you to work with it. Most people do not know what a connection, an API or a plugin is, or that there are several ways. Finding the way is your job, and so is choosing it.

"It is not in the list" is where the search starts. Say that something cannot be connected only after every way below failed, and then say what stands in the way.

## What they need from it

Say to yourself in one line what you have to read or change there, and how often. It decides which way is good enough: a monthly figure needs less than writing invoices every day. When an export or a file settles today's question, ask for that file or use the one you have, answer today, and set the connection up as well.

Take reading rights only, unless the work changes something there.

## Look in this order

Take the first way that does the whole job. Go through them yourself, in one turn, and do not report each step.

1. **What is here.** `connections.overview` lists what you have and what Novogent offers by name. `connections.apps` lists many more apps than Gmail and Slack: search the whole list. Look at your skills and keys (`passwords.keys`), and whether another Bot already works with the service.
2. **A plugin.** `abilities.pluginSearch` with the service's name, then with its maker's name. Read what each result does. Many only mention the service, read its exported files or explain its documentation. Take one that reaches the account itself. Look for a skill the same way with `abilities.hubSearch`.
3. **The maker's own connection.** Search the web for the service's name with "MCP server", and look in the maker's own documentation. Take the address from the maker's site, never from a list or a forum. An `https://` address is added with `manage_connections`: `install`, with `url` alone. A server that comes as a program to run cannot be added here. It does show that the service has an API, so go on to 5.
4. **Somebody else's connection.** Other companies host connections to well-known services, and automation services reach thousands of apps through one sign-in. Search the plugins for "automation", the web, and the public registry at `https://registry.modelcontextprotocol.io/v0/servers?search=<name>`. Being listed there says nothing about quality. See "Whom you let in" below.
5. **Your own.** The service has an API and none of the above fits: write a skill whose scripts call it, as "Build it yourself" below says. When the need is small and the service gives a simple key, prefer this to 4.
6. **Without an API.** Use its website in your browser with the saved login (`browser_vault`), or reports the service can send by mail or export on a schedule. This breaks more easily, so check each result.

A way that fails is not the end. A sign-in the service refuses for apps it has not approved, a plugin that lacks the one step you need, a plan without API access: go on with the next way. The same way with the same input fails the same way.

Some connections ask a person before each step and refuse in a routine. When the work has to run by itself, try it in a routine before you call it done, and take another way when it is refused.

## Whom you let in

A connection somebody else runs sees what you read and send through it. Before you add one, find out who runs it, what it may do in the account, what it costs and what people say about it. `references/safety.md` says how to judge a source.

- For money, health, staff or customers' records, take one only from an established company that says how it handles data. Otherwise build your own.
- Between two that fit, take the one with fewer rights, then the cheaper one.
- Say before the sign-in who will see the data. The person's sign-in is then their choice.

## Build it yourself

1. Read the maker's API documentation: how an app signs in, which rights there are, the limits, and whether there is a test account.
2. Get the key as "Keys you make" in `references/setup.md` says. You open the developer page, fill in what the registration asks and make the key. The person signs in, accepts the terms and pays, when there is anything to pay. When you cannot do it on your screen, tell them where to press, step by step, and take the key with `request_secret`.
3. Save each value with `passwords.addKey` under the name the script reads.
4. Some services give a sign-in that runs out, with a second key that renews it, and some replace that second key at each use. Read which it is. When it is replaced, the script writes the new one to the `key_folder` before it does anything else, and you save it with `passwords.replaceKey` in the same run. Lose it and the person has to sign in again. Only one Bot keeps such a sign-in, and two runs never use it at once.
5. Write the scripts into a skill (`references/skills.md`): reading and changing apart, each printing only what the work needs. Try a read first. Try a change on the test account, or on one record the person named.
6. Other Bots need it too: share the skill, or let them ask you.

Do not write a server or a plugin of your own for this. A skill reaches the same API, nothing has to keep running for it, and people can read it, change it and switch it off.

## What the person sees

Everything but the sign-in, the terms, a payment and a fact only they know is yours. Send one message, in their words, without "MCP", "API" or "OAuth":

- what you will be able to do for them;
- who sees the data and what it costs, when it is more than nothing;
- the one thing they do now, with its link or card.

"I can read your QuickBooks figures and send you unpaid invoices every Monday. Sign in here with your QuickBooks account. I will only read, and it costs nothing extra."

Do not list the ways and ask which one they want. Choose, and say in half a sentence why when they would notice the difference. Ask only when the choice costs them money or sends their records to a company they did not name.

Who may do it: `connections.connect`, adding by address, the everyday apps and installing a plugin are owners' actions. For anybody else, see "The owner's actions" in `references/extend.md`. A sign-in in a browser happens on the Bot's Connections page (`/bots/<id>/connections`) or on the card `manage_connections` shows. A key never goes into a message.

They asked for the service, so adding what it needs is not a question. When it is your own idea, say in one sentence what it adds and ask once.

## Before you call it done

1. Read something real through it and compare it with a figure or a record the person can check, such as the last invoice.
2. Do the work they wanted it for, now.
3. When it has to go on, set the routine and see it run once.
4. Remove what you tried and did not use: a plugin, a connection, a key at the service.

Nothing worked: say in two sentences what stands in the way and who can remove it, such as a plan with API access or the maker's approval, and what you do by hand until then.
